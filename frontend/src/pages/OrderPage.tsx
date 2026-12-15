import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { StatusBadge } from "../components/Badges";
import { Icon } from "../components/Icon";
import { EmptyState, PageSpinner } from "../components/PageState";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError, ordersApi } from "../lib/api";
import { formatDate, formatDateTime, formatPrice } from "../lib/format";
import type { Order } from "../lib/types";

export function OrderPage() {
  const { orderId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const { refresh } = useCart();
  const { toast } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ordersApi.get(orderId);
      setOrder(result);
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.status === 404
          ? "That order could not be found."
          : "We could not load this order just now.",
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <PageSpinner label="Loading your order..." />;

  if (error || !order) {
    return (
      <div className="mx-auto max-w-3xl px-page py-16">
        <EmptyState
          icon="receipt"
          title="Order not found"
          description={error ?? "This order may belong to another account."}
          actionLabel="View your orders"
          actionTo="/orders"
        />
      </div>
    );
  }

  const justPaid = searchParams.get("new") === "1" && order.status === "paid";

  const completeMock = async () => {
    setActionLoading(true);
    try {
      const paid = await ordersApi.confirmMock(order.id);
      setOrder(paid);
      await refresh({ silent: true }).catch(() => undefined);
      toast("Payment confirmed. Your order is on its way.");
    } catch (caught) {
      toast(
        caught instanceof ApiError ? caught.message : "Could not confirm the payment.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const sync = async () => {
    setActionLoading(true);
    try {
      const synced = await ordersApi.sync(order.id);
      setOrder(synced);
      if (synced.status === "paid") {
        await refresh({ silent: true }).catch(() => undefined);
        toast("Payment confirmed.");
      } else {
        toast("Stripe has not confirmed this payment yet. Try again in a moment.", "info");
      }
    } catch (caught) {
      toast(
        caught instanceof ApiError ? caught.message : "Could not reach Stripe.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-page py-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-muted hover:text-brand"
          >
            <Icon name="arrow-left" size={18} />
            <span className="font-label text-label">All orders</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-headline-sm text-ink md:text-headline">
              Order {order.orderNumber}
            </h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-body-md text-muted">
            Placed {formatDateTime(order.createdAt)} · {order.itemCount}{" "}
            {order.itemCount === 1 ? "item" : "items"}
          </p>
        </div>
        <Link
          to="/catalog"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 font-label text-label text-ink transition-colors hover:bg-surfaceLow"
        >
          Continue shopping
        </Link>
      </div>

      {justPaid && (
        <div className="flex items-start gap-3 rounded-lg border border-brand/20 bg-[#e7f3eb] p-4 text-brand">
          <Icon name="check" size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-label text-label">Payment succeeded</p>
            <p className="text-body-md">
              Thank you — order {order.orderNumber} is confirmed. A receipt has been
              sent to {order.email}.
            </p>
          </div>
        </div>
      )}

      {order.status === "pending" && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-line bg-surfaceLow p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2">
            <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-brand" />
            <p className="text-body-md text-muted">
              This order is awaiting payment. Stock is reserved until{" "}
              {order.expiresAt ? formatDateTime(order.expiresAt) : "your reservation expires"}.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              order.payment.provider === "mock" ? void completeMock() : void sync()
            }
            disabled={actionLoading}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-4 py-2 font-label text-label text-white transition-colors hover:bg-brand-container disabled:opacity-70"
          >
            {actionLoading
              ? "Checking..."
              : order.payment.provider === "mock"
                ? `Complete payment · ${formatPrice(order.totalCents)}`
                : "Check payment status"}
          </button>
        </div>
      )}

      {order.payment.error && (
        <div className="rounded-lg border border-danger/25 bg-dangerSoft p-4 text-body-md text-[#5c0a06]">
          {order.payment.error}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="flex flex-col gap-3 lg:col-span-8">
          <h2 className="font-display text-title text-ink">Items</h2>
          <ul className="flex flex-col gap-3">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-line bg-white p-4"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <img
                    src={item.imageUrl ?? "/images/hero-kitchen.jpg"}
                    alt={item.productName}
                    className="h-16 w-20 shrink-0 rounded-sm bg-surfaceLow object-cover"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    {item.productSlug ? (
                      <Link
                        to={`/products/${item.productSlug}`}
                        className="truncate text-title-md text-ink hover:text-brand"
                      >
                        {item.productName}
                      </Link>
                    ) : (
                      <span className="truncate text-title-md text-ink">
                        {item.productName}
                      </span>
                    )}
                    <span className="font-mono text-mono-sm text-muted">
                      {item.sku} · Qty {item.quantity}
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-muted">
                      {formatPrice(item.unitPriceCents)} each
                    </span>
                  </div>
                </div>
                <span className="font-mono text-mono tabular-nums text-ink">
                  {formatPrice(item.lineTotalCents)}
                </span>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-white p-4">
              <h3 className="font-label text-label text-ink">Delivery address</h3>
              <p className="mt-1 text-body-md text-muted">
                {order.fullName}
                <br />
                {order.shippingAddress?.line1}
                {order.shippingAddress?.line2 ? (
                  <>
                    <br />
                    {order.shippingAddress.line2}
                  </>
                ) : null}
                <br />
                {order.shippingAddress?.city}
                {order.shippingAddress?.region ? `, ${order.shippingAddress.region}` : ""}{" "}
                {order.shippingAddress?.postalCode}
                <br />
                {order.shippingAddress?.country}
              </p>
            </div>
            <div className="rounded-lg border border-line bg-white p-4">
              <h3 className="font-label text-label text-ink">Order details</h3>
              <dl className="mt-2 space-y-1 text-body-md text-muted">
                <div className="flex justify-between gap-3">
                  <dt>Email</dt>
                  <dd className="truncate text-ink">{order.email}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Placed</dt>
                  <dd className="text-ink">{formatDate(order.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Paid</dt>
                  <dd className="text-ink">{formatDate(order.paidAt)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Payment</dt>
                  <dd className="text-ink">
                    {order.payment.provider === "mock" ? "Mock (local)" : "Stripe"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <aside className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 lg:col-span-4">
          <h2 className="font-display text-headline-md text-ink">Receipt</h2>
          <div className="flex flex-col gap-2 border-b border-line pb-3">
            <div className="flex items-center justify-between">
              <span className="text-body-md text-muted">Subtotal</span>
              <span className="font-mono text-mono tabular-nums text-ink">
                {formatPrice(order.subtotalCents)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-body-md text-muted">Shipping</span>
              <span className="font-mono text-mono tabular-nums text-brand">
                {order.shippingCents === 0 ? "Free" : formatPrice(order.shippingCents)}
              </span>
            </div>
            {order.taxCents > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-body-md text-muted">Tax</span>
                <span className="font-mono text-mono tabular-nums text-ink">
                  {formatPrice(order.taxCents)}
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-title-md text-ink">Total</span>
            <span className="font-mono text-headline-md tabular-nums text-ink">
              {formatPrice(order.totalCents)}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 rounded-md bg-surfaceLow p-3 text-label-sm text-muted">
            <Icon name="truck" size={18} className="shrink-0 text-brand" />
            Free delivery over $75 · 30-day home trial
          </div>
        </aside>
      </div>
    </div>
  );
}
