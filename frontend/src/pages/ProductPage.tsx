import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { StockBadge } from "../components/Badges";
import { Icon } from "../components/Icon";
import { EmptyState, PageSpinner } from "../components/PageState";
import { QuantityStepper } from "../components/QuantityStepper";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError, catalogApi } from "../lib/api";
import { formatPrice } from "../lib/format";
import type { Product } from "../lib/types";

export function ProductPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addItem, openDrawer } = useCart();
  const { toast } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMissing(false);
    catalogApi
      .product(slug)
      .then((result) => {
        if (!cancelled) {
          setProduct(result);
          setQuantity(1);
        }
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 404) setMissing(true);
        else setError("We could not load this product just now.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <PageSpinner label="Loading product..." />;

  if (missing) {
    return (
      <div className="mx-auto max-w-3xl px-page py-16">
        <EmptyState
          icon="package"
          title="This piece has moved on"
          description="The product you are looking for may have sold out or been retired from the catalog."
          actionLabel="Back to the catalog"
          actionTo="/catalog"
        />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-page py-16">
        <EmptyState
          title="We couldn't load this product"
          description={error ?? "Please refresh the page and try again."}
          actionLabel="Back to the catalog"
          actionTo="/catalog"
        />
      </div>
    );
  }

  const soldOut = product.stock === 0;
  const total = product.priceCents * quantity;

  const handleAdd = async () => {
    if (!user) {
      toast("Sign in to add this piece to your cart.", "info");
      navigate(`/signin?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`);
      return;
    }
    setAdding(true);
    try {
      await addItem(product.id, quantity);
      toast(`${product.name} added to your cart.`);
      openDrawer();
    } catch (caught) {
      toast(
        caught instanceof ApiError ? caught.message : "Could not add that item.",
        "error",
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-page py-8">
      <div>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-brand"
        >
          <Icon name="arrow-left" size={18} />
          <span className="font-label text-label">Back to catalog</span>
        </Link>
      </div>

      <section
        aria-labelledby="product-title"
        className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="rounded-lg border border-line bg-white p-4">
            <img
              src={product.imageUrl ?? "/images/hero-kitchen.jpg"}
              alt={product.name}
              className="aspect-[4/3] w-full rounded-md bg-surfaceLow object-cover"
            />
          </div>

          {product.specs.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {product.specs.map((spec) => (
                <div
                  key={`${spec.label}-${spec.value}`}
                  className="flex flex-col gap-1 rounded-md border border-line bg-surfaceLow p-4"
                >
                  <span className="font-label text-label-sm text-muted">{spec.label}</span>
                  <span className="text-title-md text-ink">{spec.value}</span>
                </div>
              ))}
            </div>
          )}

          {product.details && (
            <div className="rounded-lg border border-line bg-white p-5">
              <h2 className="font-display text-title text-ink">About this piece</h2>
              <p className="mt-2 max-w-prose text-pretty text-body-md text-muted">
                {product.details}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5 rounded-lg border border-line bg-white p-6 lg:col-span-5 lg:p-8">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-mono-sm uppercase text-muted">
              {product.category.name} · {product.sku}
            </span>
            <StockBadge stock={product.stock} />
          </div>

          <div className="flex flex-col gap-2">
            <h1
              id="product-title"
              className="text-balance font-display text-headline-sm text-ink md:text-headline"
            >
              {product.name}
            </h1>
            <p className="font-mono text-headline-md tabular-nums text-ink">
              {formatPrice(product.priceCents)}
            </p>
          </div>

          <p className="text-pretty text-body text-muted">{product.description}</p>

          <div className="flex flex-col gap-4 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <span className="font-label text-label text-ink">Quantity</span>
              <QuantityStepper
                value={quantity}
                onChange={setQuantity}
                max={Math.max(1, Math.min(product.stock, 99))}
                disabled={soldOut}
                label={product.name}
              />
            </div>

            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={soldOut || adding}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container disabled:cursor-not-allowed disabled:bg-surfaceContainer disabled:text-muted"
            >
              <Icon name="bag" size={18} />
              {soldOut
                ? "Sold out"
                : adding
                  ? "Adding to cart..."
                  : `Add to cart — ${formatPrice(total)}`}
            </button>
          </div>

          <div className="flex flex-col gap-2 rounded-md bg-surfaceLow p-4">
            <div className="flex items-center gap-2 text-ink">
              <Icon name="truck" size={18} className="text-brand" />
              <span className="text-body-md">Free home delivery on orders over $75.00</span>
            </div>
            <div className="flex items-center gap-2 text-muted">
              <Icon name="shield" size={18} />
              <span className="text-body-md">
                30-day home trial · Protected by Stripe Checkout
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
