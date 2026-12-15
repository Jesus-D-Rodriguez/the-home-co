import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../lib/api";
import { formatPrice } from "../lib/format";
import { Icon } from "./Icon";
import { QuantityStepper } from "./QuantityStepper";

export function CartDrawer() {
  const { drawerOpen, closeDrawer, cart, loading, updateQuantity, removeItem } = useCart();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  const handleQuantity = async (itemId: string, quantity: number) => {
    try {
      await updateQuantity(itemId, quantity);
    } catch (error) {
      toast(
        error instanceof ApiError ? error.message : "Could not update that quantity.",
        "error",
      );
    }
  };

  const handleRemove = async (itemId: string) => {
    try {
      await removeItem(itemId);
      toast("Item removed from your cart.", "info");
    } catch {
      toast("Could not remove that item.", "error");
    }
  };

  const goToCheckout = () => {
    closeDrawer();
    navigate("/checkout");
  };

  const items = cart?.items ?? [];

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close cart"
        onClick={closeDrawer}
        className="absolute inset-0 bg-ink/40 animate-fade-in"
      />
      <aside
        aria-label="Shopping cart"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-line bg-white shadow-lift animate-drawer-in"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-headline-md text-ink">Your cart</h2>
            <span className="font-mono text-mono-sm tabular-nums text-muted">
              ({cart?.itemCount ?? 0} {(cart?.itemCount ?? 0) === 1 ? "item" : "items"})
            </span>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-white text-ink transition-colors duration-120 hover:bg-surfaceLow"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!user ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-lg border border-line bg-surfaceLow px-6 py-10 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white text-brand">
                <Icon name="bag" size={26} />
              </span>
              <div>
                <h3 className="font-display text-title text-ink">Sign in to shop</h3>
                <p className="mt-1 text-body-md text-muted">
                  Your cart is saved to your account, so you can pick up right where
                  you left off.
                </p>
              </div>
              <Link
                to={`/signin?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
                onClick={closeDrawer}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
              >
                Sign in
              </Link>
              <Link
                to="/signup"
                onClick={closeDrawer}
                className="font-label text-label text-brand hover:underline"
              >
                Create an account
              </Link>
            </div>
          ) : loading && !cart ? (
            <div className="space-y-3">
              {[0, 1, 2].map((key) => (
                <div
                  key={key}
                  className="flex animate-pulse gap-3 rounded-md border border-line p-3"
                >
                  <div className="h-16 w-16 rounded-sm bg-surfaceContainer" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-2/3 rounded bg-surfaceContainer" />
                    <div className="h-3 w-1/3 rounded bg-surfaceContainer" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-lg border border-line bg-surfaceLow px-6 py-10 text-center">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white text-muted">
                <Icon name="bag" size={26} />
              </span>
              <div>
                <h3 className="font-display text-title text-ink">Your cart is empty</h3>
                <p className="mt-1 text-body-md text-muted">
                  Add a few thoughtful home goods from the catalog.
                </p>
              </div>
              <Link
                to="/catalog"
                onClick={closeDrawer}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
              >
                Browse the catalog
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex gap-3 rounded-md border border-line bg-surfaceLow p-3"
                >
                  <Link
                    to={`/products/${item.product.slug}`}
                    onClick={closeDrawer}
                    className="shrink-0"
                  >
                    <img
                      src={item.product.imageUrl ?? "/images/hero-kitchen.jpg"}
                      alt={item.product.name}
                      className="h-16 w-16 rounded-sm object-cover"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      to={`/products/${item.product.slug}`}
                      onClick={closeDrawer}
                      className="truncate text-title-md text-ink hover:text-brand"
                    >
                      {item.product.name}
                    </Link>
                    <span className="font-mono text-mono-sm tabular-nums text-muted">
                      {formatPrice(item.product.priceCents)}
                    </span>
                    <QuantityStepper
                      size="sm"
                      value={item.quantity}
                      max={item.product.stock}
                      onChange={(next) => void handleQuantity(item.id, next)}
                      label={item.product.name}
                    />
                  </div>
                  <div className="flex flex-col items-end justify-between">
                    <span className="font-mono text-mono-sm tabular-nums text-ink">
                      {formatPrice(item.lineTotalCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRemove(item.id)}
                      aria-label={`Remove ${item.product.name}`}
                      className="rounded-sm p-1 text-muted transition-colors hover:text-danger"
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {user && items.length > 0 && (
          <div className="border-t border-line px-5 py-4">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-body-md text-muted">Subtotal</span>
              <span className="font-mono text-title tabular-nums text-ink">
                {formatPrice(cart?.subtotalCents ?? 0)}
              </span>
            </div>
            <p className="mb-3 text-label-sm text-muted">
              Free home delivery on orders over $75.00.
            </p>
            <button
              type="button"
              onClick={goToCheckout}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container"
            >
              <Icon name="lock" size={18} />
              Pay {formatPrice(cart?.subtotalCents ?? 0)} with Stripe
            </button>
            <Link
              to="/cart"
              onClick={closeDrawer}
              className="mt-2 block text-center font-label text-label-sm text-brand hover:underline"
            >
              View full cart
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
