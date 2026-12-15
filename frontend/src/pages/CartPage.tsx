import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import { EmptyState, PageSpinner } from "../components/PageState";
import { QuantityStepper } from "../components/QuantityStepper";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError, checkoutApi } from "../lib/api";
import { formatPrice, pluralize } from "../lib/format";

export function CartPage() {
  const { cart, loading, updateQuantity, removeItem, refresh } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [shippingConfig, setShippingConfig] = useState({
    thresholdCents: 7500,
    flatCents: 0,
  });
  const [busyItem, setBusyItem] = useState<string | null>(null);

  useEffect(() => {
    void refresh({ silent: true });
    checkoutApi
      .config()
      .then((config) =>
        setShippingConfig({
          thresholdCents: config.freeShippingThresholdCents,
          flatCents: config.shippingFlatCents,
        }),
      )
      .catch(() => undefined);
  }, [refresh]);

  if (loading && !cart) return <PageSpinner label="Loading your cart..." />;

  const items = cart?.items ?? [];
  const subtotal = cart?.subtotalCents ?? 0;
  const shipping =
    subtotal === 0 || subtotal >= shippingConfig.thresholdCents
      ? 0
      : shippingConfig.flatCents;
  const total = subtotal + shipping;

  const changeQuantity = async (itemId: string, quantity: number) => {
    setBusyItem(itemId);
    try {
      await updateQuantity(itemId, quantity);
    } catch (error) {
      toast(
        error instanceof ApiError ? error.message : "Could not update that quantity.",
        "error",
      );
    } finally {
      setBusyItem(null);
    }
  };

  const remove = async (itemId: string, name: string) => {
    setBusyItem(itemId);
    try {
      await removeItem(itemId);
      toast(`${name} removed from your cart.`, "info");
    } catch {
      toast("Could not remove that item.", "error");
    } finally {
      setBusyItem(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-page py-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-headline-sm text-ink md:text-headline">
            Shopping cart
          </h1>
          <p className="text-body-md tabular-nums text-muted">
            {cart?.itemCount ?? 0} {pluralize(cart?.itemCount ?? 0, "item")} ready for
            checkout
          </p>
        </div>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-brand hover:underline"
        >
          <Icon name="arrow-left" size={18} />
          <span className="font-label text-label">Continue shopping</span>
        </Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon="bag"
          title="Your cart is empty"
          description="Browse the household catalog to add a few thoughtful pieces."
          actionLabel="Browse the catalog"
          actionTo="/catalog"
        />
      ) : (
        <section
          aria-label="Cart items and order summary"
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
        >
          <div className="flex flex-col gap-3 lg:col-span-8">
            <ul className="flex flex-col gap-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4">
                    <Link to={`/products/${item.product.slug}`} className="shrink-0">
                      <img
                        src={item.product.imageUrl ?? "/images/hero-kitchen.jpg"}
                        alt={item.product.name}
                        className="h-20 w-24 rounded-md bg-surfaceLow object-cover"
                      />
                    </Link>
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-mono-sm text-muted">
                        {item.product.sku}
                      </span>
                      <Link
                        to={`/products/${item.product.slug}`}
                        className="text-title-md text-ink hover:text-brand"
                      >
                        {item.product.name}
                      </Link>
                      <span className="line-clamp-1 text-body-md text-muted">
                        {item.product.description}
                      </span>
                      <span className="font-mono text-mono-sm tabular-nums text-muted">
                        {formatPrice(item.product.priceCents)} each
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-5 sm:justify-end">
                    <QuantityStepper
                      value={item.quantity}
                      max={item.product.stock}
                      disabled={busyItem === item.id}
                      onChange={(next) => void changeQuantity(item.id, next)}
                      label={item.product.name}
                    />
                    <span className="w-20 text-right font-mono text-mono tabular-nums text-ink">
                      {formatPrice(item.lineTotalCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void remove(item.id, item.product.name)}
                      aria-label={`Remove ${item.product.name}`}
                      className="rounded-sm p-1.5 text-muted transition-colors hover:text-danger"
                    >
                      <Icon name="trash" size={20} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <Link
              to="/catalog"
              className="inline-flex w-fit items-center gap-1.5 font-label text-label text-brand hover:underline"
            >
              <Icon name="plus" size={16} />
              Add more home goods
            </Link>
          </div>

          <aside className="flex flex-col gap-5 rounded-lg border border-line bg-white p-6 lg:col-span-4">
            <h2 className="font-display text-headline-md text-ink">Order summary</h2>

            <div className="flex flex-col gap-2 border-b border-line pb-4">
              <div className="flex items-center justify-between">
                <span className="text-body-md text-muted">Subtotal</span>
                <span className="font-mono text-mono tabular-nums text-ink">
                  {formatPrice(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-body-md text-muted">Shipping</span>
                <span className="font-mono text-mono tabular-nums text-brand">
                  {shipping === 0 ? "Free" : formatPrice(shipping)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-title-md text-ink">Total</span>
              <span className="font-mono text-headline-md tabular-nums text-ink">
                {formatPrice(total)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/checkout")}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container"
            >
              <Icon name="lock" size={18} />
              Proceed to Stripe checkout
            </button>

            <p className="text-center text-label-sm text-muted">
              Taxes calculated at checkout · JWT session verified
            </p>
          </aside>
        </section>
      )}
    </div>
  );
}
