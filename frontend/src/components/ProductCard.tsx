import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../lib/api";
import { formatPrice } from "../lib/format";
import type { Product } from "../lib/types";
import { StockBadge } from "./Badges";
import { Icon } from "./Icon";

export function ProductCard({ product }: { product: Product }) {
  const { user } = useAuth();
  const { addItem, openDrawer } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [adding, setAdding] = useState(false);

  const soldOut = product.stock === 0;

  const handleAdd = async () => {
    if (!user) {
      toast("Sign in to start a cart — it only takes a moment.", "info");
      navigate(`/signin?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`);
      return;
    }
    setAdding(true);
    try {
      await addItem(product.id, 1);
      toast(`${product.name} added to your cart.`);
      openDrawer();
    } catch (error) {
      toast(
        error instanceof ApiError ? error.message : "Could not add that item.",
        "error",
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="flex h-full flex-col justify-between gap-4 rounded-lg border border-line bg-white p-4 transition-colors duration-120 hover:border-outline">
      <div className="flex flex-col gap-4">
        <Link to={`/products/${product.slug}`} className="group block overflow-hidden rounded-md">
          <img
            src={product.imageUrl ?? "/images/hero-kitchen.jpg"}
            alt={product.name}
            loading="lazy"
            className="aspect-[4/3] w-full rounded-md bg-surfaceLow object-cover transition-transform duration-240 group-hover:scale-[1.02]"
          />
        </Link>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-mono-sm text-muted">{product.sku}</span>
          <StockBadge stock={product.stock} />
        </div>
        <header className="flex flex-col gap-1">
          <Link
            to={`/products/${product.slug}`}
            className="text-title-md text-ink transition-colors hover:text-brand"
          >
            {product.name}
          </Link>
          <p className="line-clamp-2 text-body-md text-muted">{product.description}</p>
        </header>
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-surfaceContainer pt-3">
        <span className="font-mono text-mono tabular-nums text-ink">
          {formatPrice(product.priceCents)}
        </span>
        <button
          type="button"
          onClick={() => void handleAdd()}
          disabled={soldOut || adding}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand px-3 py-2 font-label text-label text-white transition-colors duration-120 hover:bg-brand-container disabled:cursor-not-allowed disabled:bg-surfaceContainer disabled:text-muted"
        >
          {adding ? "Adding..." : soldOut ? "Sold out" : "Add to cart"}
          {!soldOut && !adding && <Icon name="plus" size={15} />}
        </button>
      </footer>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-lg border border-line bg-white p-4"
        >
          <div className="aspect-[4/3] rounded-md bg-surfaceContainer" />
          <div className="mt-4 h-3 w-1/3 rounded bg-surfaceContainer" />
          <div className="mt-3 h-4 w-3/4 rounded bg-surfaceContainer" />
          <div className="mt-2 h-3 w-2/3 rounded bg-surfaceContainer" />
          <div className="mt-4 flex items-center justify-between border-t border-surfaceContainer pt-3">
            <div className="h-4 w-16 rounded bg-surfaceContainer" />
            <div className="h-8 w-24 rounded bg-surfaceContainer" />
          </div>
        </div>
      ))}
    </div>
  );
}
