import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Icon } from "../components/Icon";
import { EmptyState, PageSpinner } from "../components/PageState";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError, checkoutApi, ordersApi } from "../lib/api";
import { formatPrice } from "../lib/format";
import type { CheckoutConfig, CheckoutSession, Order } from "../lib/types";

interface ShippingForm {
  email: string;
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

const initialForm: ShippingForm = {
  email: "",
  fullName: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
};

export function CheckoutPage() {
  const { user } = useAuth();
  const { cart, refresh } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [config, setConfig] = useState<CheckoutConfig | null>(null);
  const [form, setForm] = useState<ShippingForm>(initialForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [session, setSession] = useState<CheckoutSession | null>(null);

  useEffect(() => {
    checkoutApi.config().then(setConfig).catch(() => undefined);
    void refresh({ silent: true });
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      email: current.email || user.email,
      fullName: current.fullName || user.fullName,
    }));
  }, [user]);

  const update = (key: keyof ShippingForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submitDetails = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await checkoutApi.create({
        shipping: {
          email: form.email,
          fullName: form.fullName,
          line1: form.line1,
          line2: form.line2 || undefined,
          city: form.city,
          region: form.region || undefined,
          postalCode: form.postalCode,
          country: form.country,
        },
      });
      setSession(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        if (Array.isArray(caught.details)) {
          const mapped: Record<string, string> = {};
          for (const detail of caught.details as Array<{ path?: string; message?: string }>) {
            if (detail.path && detail.message) {
              mapped[detail.path.replace("shipping.", "")] = detail.message;
            }
          }
          setFieldErrors(mapped);
        }
      } else {
        setError("Checkout could not be started. Please try again.");
      }
    } finally {
      setCreating(false);
    }
  };

  const finishOrder = async (order: Order) => {
    await refresh({ silent: true }).catch(() => undefined);
    toast("Payment received — your order is confirmed.");
    navigate(`/orders/${order.id}?new=1`, { replace: true });
  };

  if (!user) return <PageSpinner />;

  const items = session?.order.items ?? [];
  const cartItems = cart?.items ?? [];
  const detailsSubtotal = cart?.subtotalCents ?? 0;
  const estimatedShipping = !config
    ? 0
    : detailsSubtotal >= config.freeShippingThresholdCents
      ? 0
      : config.shippingFlatCents;
  const estimatedTax = config ? Math.round(detailsSubtotal * config.taxRate) : 0;
  const estimatedTotal = detailsSubtotal + estimatedShipping + estimatedTax;
  const showEmpty = !session && cartItems.length === 0;

  return (
    <div className="mx-auto w-full max-w-5xl px-page py-8">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <div>
            <h1 className="font-display text-headline-sm text-ink md:text-headline">
              Checkout
            </h1>
            <p className="mt-1 text-body-md text-muted">
              {session
                ? `Order ${session.order.orderNumber} · complete your payment`
                : "Contact, delivery, and payment in one secure step."}
            </p>
          </div>

          {showEmpty ? (
            <EmptyState
              icon="bag"
              title="Your cart is empty"
              description="Add a few home goods before heading to checkout."
              actionLabel="Browse the catalog"
              actionTo="/catalog"
            />
          ) : session ? (
            <>
              <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-title text-ink">Delivery details</h2>
                    <p className="mt-1 text-body-md text-muted">
                      {session.order.fullName}
                      <br />
                      {session.order.shippingAddress?.line1}
                      {session.order.shippingAddress?.line2
                        ? `, ${session.order.shippingAddress.line2}`
                        : ""}
                      <br />
                      {session.order.shippingAddress?.city}
                      {session.order.shippingAddress?.region
                        ? `, ${session.order.shippingAddress.region}`
                        : ""}{" "}
                      {session.order.shippingAddress?.postalCode}
                      <br />
                      {session.order.email}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f3eb] px-2.5 py-1 font-label text-label-sm text-brand">
                    <Icon name="check" size={14} />
                    Reserved
                  </span>
                </div>
              </section>

              {session.payment.mode === "mock" ? (
                <MockPayment
                  order={session.order}
                  onPaid={() => finishOrder(session.order)}
                />
              ) : session.payment.clientSecret && session.payment.publishableKey ? (
                <StripePayment
                  clientSecret={session.payment.clientSecret}
                  publishableKey={session.payment.publishableKey}
                  order={session.order}
                  onPaid={finishOrder}
                />
              ) : (
                <div className="rounded-lg border border-danger/25 bg-dangerSoft p-5 text-body-md text-[#5c0a06]">
                  Stripe is configured but the payment form could not be loaded. Please
                  refresh and try again.
                </div>
              )}

              <p className="text-center text-label-sm text-muted">
                Stock is reserved for 30 minutes while you pay.{" "}
                <Link to="/cart" className="text-brand hover:underline">
                  Return to cart
                </Link>
              </p>
            </>
          ) : (
            <form onSubmit={submitDetails} className="flex flex-col gap-5" noValidate>
              <section className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5">
                <h2 className="font-display text-title text-ink">1. Contact &amp; shipping</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    label="Email address"
                    id="checkout-email"
                    type="email"
                    value={form.email}
                    onChange={(value) => update("email", value)}
                    error={fieldErrors.email}
                    className="sm:col-span-2"
                    autoComplete="email"
                    required
                  />
                  <Field
                    label="Full name"
                    id="checkout-name"
                    value={form.fullName}
                    onChange={(value) => update("fullName", value)}
                    error={fieldErrors.fullName}
                    className="sm:col-span-2"
                    autoComplete="name"
                    required
                  />
                  <Field
                    label="Street address"
                    id="checkout-line1"
                    value={form.line1}
                    onChange={(value) => update("line1", value)}
                    error={fieldErrors.line1}
                    className="sm:col-span-2"
                    autoComplete="address-line1"
                    required
                  />
                  <Field
                    label="Apartment, suite, etc. (optional)"
                    id="checkout-line2"
                    value={form.line2}
                    onChange={(value) => update("line2", value)}
                    className="sm:col-span-2"
                    autoComplete="address-line2"
                  />
                  <Field
                    label="City"
                    id="checkout-city"
                    value={form.city}
                    onChange={(value) => update("city", value)}
                    error={fieldErrors.city}
                    autoComplete="address-level2"
                    required
                  />
                  <Field
                    label="State / region"
                    id="checkout-region"
                    value={form.region}
                    onChange={(value) => update("region", value)}
                    autoComplete="address-level1"
                  />
                  <Field
                    label="Postal code"
                    id="checkout-postal"
                    value={form.postalCode}
                    onChange={(value) => update("postalCode", value)}
                    error={fieldErrors.postalCode}
                    autoComplete="postal-code"
                    mono
                    required
                  />
                  <div className="flex flex-col gap-1">
                    <label htmlFor="checkout-country" className="font-label text-label text-ink">
                      Country
                    </label>
                    <select
                      id="checkout-country"
                      value={form.country}
                      onChange={(event) => update("country", event.target.value)}
                      autoComplete="country"
                      className="rounded-md border border-line bg-surface px-3 py-2 text-body-md text-ink focus:border-brand focus:outline-none"
                    >
                      <option value="US">United States</option>
                      <option value="CA">Canada</option>
                      <option value="GB">United Kingdom</option>
                      <option value="AU">Australia</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-title text-ink">2. Payment details</h2>
                  <span className="font-mono text-mono-sm text-muted">
                    {config?.mode === "stripe" ? "Powered by Stripe" : "Secure demo checkout"}
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-md bg-surfaceLow p-3 text-body-md text-muted">
                  <Icon name="lock" size={18} className="shrink-0 text-brand" />
                  {config?.mode === "stripe"
                    ? "Your card details are handled by Stripe and never touch our servers."
                    : "Stripe keys are not configured, so this build uses a local mock payment. No card is charged."}
                </div>
                <p className="text-label-sm text-muted">
                  Payment is collected on the next step, after we reserve your items.
                </p>
              </section>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-danger/25 bg-dangerSoft px-4 py-3 text-body-md text-[#5c0a06]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={creating || cartItems.length === 0}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container disabled:cursor-not-allowed disabled:opacity-70"
              >
                <Icon name="lock" size={18} />
                {creating ? "Reserving your items..." : "Continue to payment"}
              </button>
            </form>
          )}
        </div>

        <aside className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5 lg:col-span-5">
          <h2 className="font-display text-headline-md text-ink">Order summary</h2>

          <ul className="flex flex-col gap-3 border-b border-line pb-4">
            {items.length > 0
              ? items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={item.imageUrl ?? "/images/hero-kitchen.jpg"}
                        alt={item.productName}
                        className="h-12 w-12 shrink-0 rounded-sm bg-surfaceLow object-cover"
                      />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-title-md text-ink">
                          {item.productName}
                        </span>
                        <span className="font-mono text-mono-sm text-muted">
                          Qty: {item.quantity}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-mono tabular-nums text-ink">
                      {formatPrice(item.lineTotalCents)}
                    </span>
                  </li>
                ))
              : cartItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={item.product.imageUrl ?? "/images/hero-kitchen.jpg"}
                        alt={item.product.name}
                        className="h-12 w-12 shrink-0 rounded-sm bg-surfaceLow object-cover"
                      />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-title-md text-ink">
                          {item.product.name}
                        </span>
                        <span className="font-mono text-mono-sm text-muted">
                          Qty: {item.quantity}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-mono tabular-nums text-ink">
                      {formatPrice(item.lineTotalCents)}
                    </span>
                  </li>
                ))}
            {items.length === 0 && cartItems.length === 0 && (
              <li className="py-4 text-center text-body-md text-muted">
                Your cart is empty.
              </li>
            )}
          </ul>

          {session ? (
            <>
              <div className="flex flex-col gap-2 border-b border-line pb-4">
                <SummaryRow label="Subtotal" value={formatPrice(session.order.subtotalCents)} />
                <SummaryRow
                  label="Shipping"
                  value={
                    session.order.shippingCents === 0
                      ? "Free"
                      : formatPrice(session.order.shippingCents)
                  }
                  accent
                />
                {session.order.taxCents > 0 && (
                  <SummaryRow label="Tax" value={formatPrice(session.order.taxCents)} />
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-title text-ink">Total due</span>
                <span className="font-mono text-headline-md tabular-nums text-ink">
                  {formatPrice(session.order.totalCents)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2 border-b border-line pb-4">
                <SummaryRow label="Subtotal" value={formatPrice(detailsSubtotal)} />
                <SummaryRow
                  label="Shipping"
                  value={
                    estimatedShipping === 0 ? "Free" : formatPrice(estimatedShipping)
                  }
                  accent
                />
                {estimatedTax > 0 && (
                  <SummaryRow label="Estimated tax" value={formatPrice(estimatedTax)} />
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-title text-ink">Estimated total</span>
                <span className="font-mono text-headline-md tabular-nums text-ink">
                  {formatPrice(estimatedTotal)}
                </span>
              </div>
            </>
          )}

          <div className="flex items-start gap-2 rounded-md bg-surfaceLow p-3 text-label-sm text-muted">
            <Icon name="shield" size={18} className="mt-0.5 shrink-0 text-brand" />
            <span>
              30-day home trial on every order. Questions? We answer every note at
              hello@thehomeco.com.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-body-md text-muted">{label}</span>
      <span
        className={`font-mono text-mono tabular-nums ${accent ? "text-brand" : "text-ink"}`}
      >
        {value}
      </span>
    </div>
  );
}

function Field({
  label,
  id,
  value,
  onChange,
  error,
  type = "text",
  className = "",
  autoComplete,
  mono = false,
  required = false,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: string;
  className?: string;
  autoComplete?: string;
  mono?: boolean;
  required?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="font-label text-label text-ink">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        required={required}
        className={`rounded-md border bg-surface px-3 py-2 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none ${
          error ? "border-danger" : "border-line"
        } ${mono ? "font-mono" : ""}`}
      />
      {error && <p className="text-label-sm text-danger">{error}</p>}
    </div>
  );
}

function MockPayment({ order, onPaid }: { order: Order; onPaid: () => void }) {
  const { toast } = useToast();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      await ordersApi.confirmMock(order.id);
      onPaid();
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : "The mock payment could not complete.",
      );
      toast("The mock payment could not complete.", "error");
    } finally {
      setPaying(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-title text-ink">Payment details</h2>
        <span className="rounded-full bg-accentSoft px-2.5 py-1 font-label text-label-sm text-accentInk">
          Local mock mode
        </span>
      </div>
      <div className="flex flex-col gap-2 rounded-md border border-line bg-surfaceLow p-4">
        <div className="flex items-center justify-between">
          <span className="font-label text-label-sm text-muted">Card number</span>
          <span className="font-mono text-mono text-ink">4242 4242 4242 4242</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-label text-label-sm text-muted">Expiration</span>
          <span className="font-mono text-mono text-ink">08 / 28</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-label text-label-sm text-muted">CVC</span>
          <span className="font-mono text-mono text-ink">424</span>
        </div>
      </div>
      <p className="text-label-sm text-muted">
        Stripe keys are not configured in this environment. This button marks order{" "}
        {order.orderNumber} paid locally and releases the reserved stock into your order.
      </p>
      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/25 bg-dangerSoft px-3 py-2 text-body-md text-[#5c0a06]"
        >
          {error}
        </div>
      )}
      <button
        type="button"
        onClick={() => void pay()}
        disabled={paying}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container disabled:opacity-70"
      >
        <Icon name="lock" size={18} />
        {paying ? "Confirming payment..." : `Pay ${formatPrice(order.totalCents)}`}
      </button>
    </section>
  );
}

function StripePayment({
  clientSecret,
  publishableKey,
  order,
  onPaid,
}: {
  clientSecret: string;
  publishableKey: string;
  order: Order;
  onPaid: (order: Order) => void | Promise<void>;
}) {
  const stripePromise = useMemo(() => loadStripe(publishableKey), [publishableKey]);

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: "stripe",
          variables: {
            colorPrimary: "#004526",
            colorBackground: "#FFFFFF",
            colorText: "#191C1C",
            colorDanger: "#BA1A1A",
            fontFamily: '"Work Sans", sans-serif',
            borderRadius: "12px",
          },
        },
      }}
    >
      <StripePaymentInner order={order} onPaid={onPaid} />
    </Elements>
  );
}

function StripePaymentInner({
  order,
  onPaid,
}: {
  order: Order;
  onPaid: (order: Order) => void | Promise<void>;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);

    const { error: stripeError, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
    });

    if (stripeError) {
      setError(stripeError.message ?? "Payment could not be confirmed.");
      setSubmitting(false);
      return;
    }

    if (!paymentIntent || paymentIntent.status !== "succeeded") {
      setError(
        "Payment is still processing. Check your order page in a moment to confirm.",
      );
      setSubmitting(false);
      return;
    }

    try {
      const synced = await ordersApi.sync(order.id);
      await onPaid(synced);
    } catch {
      setError(
        "Payment succeeded, but we could not refresh your order. Open your orders page to confirm.",
      );
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={pay}
      className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-title text-ink">Payment details</h2>
        <span className="font-mono text-mono-sm text-muted">Powered by Stripe</span>
      </div>
      <PaymentElement options={{ layout: "tabs" }} />
      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/25 bg-dangerSoft px-3 py-2 text-body-md text-[#5c0a06]"
        >
          {error}
        </div>
      )}
      <button
        type="submit"
        disabled={!stripe || submitting}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container disabled:cursor-not-allowed disabled:opacity-70"
      >
        <Icon name="lock" size={18} />
        {submitting ? "Processing payment..." : `Pay ${formatPrice(order.totalCents)}`}
      </button>
    </form>
  );
}
