import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProductGrid, ProductGridSkeleton } from "../components/ProductCard";
import { EmptyState, ErrorPanel } from "../components/PageState";
import { Icon } from "../components/Icon";
import { catalogApi } from "../lib/api";
import type { Category, Product } from "../lib/types";

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name A–Z" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
] as const;

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") ?? "";
  const category = searchParams.get("category") ?? "";
  const sort = (searchParams.get("sort") ?? "newest") as (typeof SORTS)[number]["value"];

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    catalogApi.categories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await catalogApi.products({
        search: search || undefined,
        category: category || undefined,
        sort,
        page,
        limit: 12,
      });
      setProducts((current) =>
        page === 1 ? result.products : [...current, ...result.products],
      );
      setTotalPages(result.pagination.totalPages);
    } catch {
      setError("We could not load the catalog just now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [search, category, sort, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, category, sort]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => setSearchParams({}, { replace: true });

  const resultsLabel = useMemo(() => {
    if (loading && page === 1) return "Loading home goods...";
    const count = products.length;
    return `Showing ${count} ${count === 1 ? "product" : "products"}${
      search ? ` for “${search}”` : ""
    }`;
  }, [loading, page, products.length, search]);

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-section px-page py-8">
      <section
        aria-labelledby="hero-heading"
        className="grid grid-cols-1 items-center gap-6 rounded-lg border border-line bg-surfaceLow p-5 lg:grid-cols-12 lg:p-8"
      >
        <div className="flex flex-col items-start gap-4 lg:col-span-6">
          <span className="inline-flex items-center rounded-full bg-accentSoft px-2.5 py-1 font-label text-label-sm text-accentInk">
            Home essentials
          </span>
          <h1
            id="hero-heading"
            className="text-balance font-display text-display-sm text-ink md:text-display"
          >
            Thoughtful goods for every room.
          </h1>
          <p className="max-w-prose text-pretty text-body text-muted">
            Enameled cast iron cookware, organic waffle linens, woven storage, and
            warm home lighting — in stock and ready to ship.
          </p>
          <a
            href="#catalog"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
          >
            Browse home goods
            <Icon name="arrow-down" size={18} />
          </a>
        </div>
        <div className="lg:col-span-6">
          <img
            src="/images/hero-kitchen.jpg"
            alt="Sunlit kitchen counter with a cast iron dutch oven, cutting board, and linen towels"
            className="aspect-[16/9] w-full rounded-md border border-line object-cover"
          />
        </div>
      </section>

      <section id="catalog" aria-labelledby="catalog-heading" className="flex flex-col gap-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="flex flex-col gap-1">
            <h2
              id="catalog-heading"
              className="font-display text-headline-sm text-ink md:text-headline"
            >
              Household catalog
            </h2>
            <p className="text-body-md tabular-nums text-muted">{resultsLabel}</p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Filter by category"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                onClick={() => updateParam("category", "")}
                aria-pressed={!category}
                className={`inline-flex items-center rounded-full px-4 py-2 font-label text-label transition-colors duration-120 ${
                  !category
                    ? "bg-brand text-white"
                    : "border border-line bg-white text-muted hover:bg-surfaceLow hover:text-ink"
                }`}
              >
                All items
              </button>
              {categories.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => updateParam("category", entry.slug)}
                  aria-pressed={category === entry.slug}
                  className={`inline-flex items-center rounded-full px-4 py-2 font-label text-label transition-colors duration-120 ${
                    category === entry.slug
                      ? "bg-brand text-white"
                      : "border border-line bg-white text-muted hover:bg-surfaceLow hover:text-ink"
                  }`}
                >
                  {entry.name}
                </button>
              ))}
            </div>

            <label className="sr-only" htmlFor="catalog-sort">
              Sort products
            </label>
            <select
              id="catalog-sort"
              value={sort}
              onChange={(event) => updateParam("sort", event.target.value)}
              className="rounded-md border border-line bg-white px-3 py-2 font-label text-label text-ink focus:border-brand focus:outline-none"
            >
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? (
          <ErrorPanel message={error} onRetry={() => void load()} />
        ) : loading && page === 1 ? (
          <ProductGridSkeleton />
        ) : products.length === 0 ? (
          <EmptyState
            title="No matching items"
            description="Try clearing your search term or switching back to all items."
            actionLabel="Reset filters"
            onAction={resetFilters}
          />
        ) : (
          <>
            <ProductGrid products={products} />
            {page < totalPages && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setPage((current) => current + 1)}
                  disabled={loading}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-5 py-2 font-label text-label text-ink transition-colors hover:bg-surfaceLow disabled:opacity-60"
                >
                  {loading ? "Loading..." : "Load more products"}
                </button>
              </div>
            )}
          </>
        )}

        <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-line bg-white p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surfaceLow text-brand">
              <Icon name="truck" size={20} />
            </span>
            <div>
              <p className="text-title-md text-ink">Free home delivery over $75</p>
              <p className="text-body-md text-muted">
                Carefully packed, with a 30-day home trial on every order.
              </p>
            </div>
          </div>
          <Link
            to="/cart"
            className="font-label text-label text-brand hover:underline"
          >
            View your cart →
          </Link>
        </div>
      </section>
    </div>
  );
}
