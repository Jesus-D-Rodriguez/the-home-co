import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { StatusBadge, StockBadge } from "../components/Badges";
import { Icon } from "../components/Icon";
import { ErrorPanel, PageSpinner } from "../components/PageState";
import { useToast } from "../context/ToastContext";
import { ApiError, adminApi, catalogApi } from "../lib/api";
import { formatDate, formatPrice } from "../lib/format";
import type { AdminStats, Category, Order, Product } from "../lib/types";

interface ProductFormState {
  sku: string;
  name: string;
  categorySlug: string;
  price: string;
  stock: string;
  imageUrl: string;
  description: string;
  details: string;
  isActive: boolean;
}

const emptyForm: ProductFormState = {
  sku: "",
  name: "",
  categorySlug: "kitchen",
  price: "",
  stock: "0",
  imageUrl: "",
  description: "",
  details: "",
  isActive: true,
};

export function AdminPage() {
  const { toast } = useToast();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [lowStock, setLowStock] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadProducts = useCallback(async () => {
    setListLoading(true);
    try {
      const result = await adminApi.products({
        search: search || undefined,
        category: category || undefined,
        lowStock: lowStock || undefined,
        includeInactive,
        limit: 48,
        sort: "name",
      });
      setProducts(result.products);
    } catch {
      setError("We could not load inventory just now.");
    } finally {
      setListLoading(false);
    }
  }, [search, category, lowStock, includeInactive]);

  const loadSummary = useCallback(async () => {
    try {
      const [nextStats, nextOrders] = await Promise.all([
        adminApi.stats(),
        adminApi.orders({ limit: 5 }),
      ]);
      setStats(nextStats);
      setOrders(nextOrders.orders);
    } catch {
      setStats(null);
    }
  }, []);

  useEffect(() => {
    catalogApi
      .categories()
      .then((next) => {
        setCategories(next);
        setForm((current) =>
          next.some((entry) => entry.slug === current.categorySlug)
            ? current
            : { ...current, categorySlug: next[0]?.slug ?? "kitchen" },
        );
      })
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      adminApi.stats(),
      adminApi.orders({ limit: 5 }),
      adminApi.products({ limit: 48, sort: "name", includeInactive: false }),
    ])
      .then(([nextStats, nextOrders, nextProducts]) => {
        setStats(nextStats);
        setOrders(nextOrders.orders);
        setProducts(nextProducts.products);
      })
      .catch(() => setError("We could not load the admin panel just now."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const refreshAll = async () => {
    await Promise.all([loadProducts(), loadSummary()]);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, categorySlug: categories[0]?.slug ?? "kitchen" });
    setFormError(null);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      sku: product.sku,
      name: product.name,
      categorySlug: product.category.slug,
      price: (product.priceCents / 100).toFixed(2),
      stock: String(product.stock),
      imageUrl: product.imageUrl ?? "",
      description: product.description,
      details: product.details,
      isActive: product.isActive,
    });
    setFormError(null);
    setFieldErrors({});
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditing(null);
    setFormError(null);
    setFieldErrors({});
  };

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [modalOpen, saving]);

  const setField = <K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submitProduct = async (event: FormEvent) => {
    event.preventDefault();
    const priceValue = Number.parseFloat(form.price);
    const stockValue = Number.parseInt(form.stock, 10);

    if (!form.sku.trim() || !form.name.trim()) {
      setFormError("Please add a SKU and product name.");
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setFormError("Enter a valid price in dollars.");
      return;
    }
    if (!Number.isFinite(stockValue) || stockValue < 0) {
      setFormError("Enter a valid stock quantity.");
      return;
    }

    setSaving(true);
    setFormError(null);
    setFieldErrors({});

    const payload = {
      sku: form.sku.trim().toUpperCase(),
      name: form.name.trim(),
      categorySlug: form.categorySlug,
      priceCents: Math.round(priceValue * 100),
      stock: stockValue,
      imageUrl: form.imageUrl.trim(),
      description: form.description.trim(),
      details: form.details.trim(),
      isActive: form.isActive,
    };

    try {
      if (editing) {
        await adminApi.update(editing.id, payload);
        toast(`${payload.name} updated.`);
      } else {
        await adminApi.create(payload);
        toast(`${payload.name} added to the catalog.`);
      }
      setModalOpen(false);
      setEditing(null);
      await refreshAll();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setFormError(caught.message);
        if (Array.isArray(caught.details)) {
          const mapped: Record<string, string> = {};
          for (const detail of caught.details as Array<{ path?: string; message?: string }>) {
            if (detail.path && detail.message) mapped[detail.path] = detail.message;
          }
          setFieldErrors(mapped);
        } else if (caught.details && typeof caught.details === "object") {
          setFieldErrors(caught.details as Record<string, string>);
        }
      } else {
        setFormError("The product could not be saved.");
      }
    } finally {
      setSaving(false);
    }
  };

  const archive = async (product: Product) => {
    if (
      !window.confirm(
        `Archive ${product.name}? It will be hidden from the storefront but order history is kept.`,
      )
    ) {
      return;
    }
    setDeletingId(product.id);
    try {
      await adminApi.archive(product.id);
      toast(`${product.name} archived.`, "info");
      await refreshAll();
    } catch (caught) {
      toast(
        caught instanceof ApiError ? caught.message : "The product could not be archived.",
        "error",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const lowStockThreshold = stats?.lowStockThreshold ?? 5;
  const filteredCount = useMemo(() => products.length, [products]);

  if (loading) return <PageSpinner label="Loading inventory..." />;

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-page py-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-headline-sm text-ink md:text-headline">
            Household catalog &amp; inventory
          </h1>
          <p className="mt-1 text-body-md text-muted">
            Add new household items, update unit prices, and manage warehouse stock
            quantities.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
        >
          <Icon name="plus" size={18} />
          Add product
        </button>
      </div>

      <section aria-label="Inventory summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Total SKUs" value={String(stats?.totalSkus ?? 0)} />
        <Metric label="Total units in stock" value={String(stats?.totalUnits ?? 0)} />
        <Metric
          label={`Low stock alerts (< ${lowStockThreshold})`}
          value={String(stats?.lowStockCount ?? 0)}
          accent
        />
        <Metric
          label="Revenue from paid orders"
          value={stats ? formatPrice(stats.revenueCents) : "$0.00"}
        />
      </section>

      {error && <ErrorPanel message={error} onRetry={() => window.location.reload()} />}

      <section
        aria-label="Product inventory table"
        className="overflow-hidden rounded-lg border border-line bg-white"
      >
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center rounded-md border border-line bg-surface px-3">
              <Icon name="search" size={18} className="text-muted" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search SKU or product name"
                aria-label="Search inventory"
                className="w-full border-0 bg-transparent px-2 py-2 text-body-md text-ink focus:outline-none"
              />
            </div>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filter by category"
              className="rounded-md border border-line bg-surface px-3 py-2 font-label text-label text-ink focus:border-brand focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((entry) => (
                <option key={entry.id} value={entry.slug}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-label text-label-sm text-muted">
              <input
                type="checkbox"
                checked={lowStock}
                onChange={(event) => setLowStock(event.target.checked)}
                className="h-4 w-4 rounded-sm border-line text-brand focus:ring-brand"
              />
              Low stock only
            </label>
            <label className="inline-flex items-center gap-2 font-label text-label-sm text-muted">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
                className="h-4 w-4 rounded-sm border-line text-brand focus:ring-brand"
              />
              Show archived
            </label>
            <span className="font-mono text-mono-sm tabular-nums text-muted">
              {filteredCount} shown
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-surfaceLow">
                <Th>SKU</Th>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th align="right">Price</Th>
                <Th align="right">Stock</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surfaceContainer">
              {products.map((product) => (
                <tr
                  key={product.id}
                  className="transition-colors duration-120 hover:bg-surfaceLow"
                >
                  <td className="px-4 py-3 font-mono text-mono-sm text-muted">
                    {product.sku}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-title-md text-ink">{product.name}</span>
                      {!product.isActive && (
                        <span className="rounded-full bg-surfaceHigh px-2 py-0.5 font-label text-label-sm text-muted">
                          Archived
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-body-md text-muted">
                    {product.category.name}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono tabular-nums text-ink">
                    {formatPrice(product.priceCents)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StockBadge stock={product.stock} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(product)}
                        className="rounded-sm border border-line bg-white px-2.5 py-1 font-label text-label-sm text-ink transition-colors hover:bg-surfaceLow"
                      >
                        Edit
                      </button>
                      {product.isActive && (
                        <button
                          type="button"
                          onClick={() => void archive(product)}
                          disabled={deletingId === product.id}
                          aria-label={`Archive ${product.name}`}
                          className="rounded-sm p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
                        >
                          <Icon name="trash" size={18} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 && !listLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-body-md text-muted">
                    No products match these filters.
                  </td>
                </tr>
              )}
              {listLoading && products.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-body-md text-muted">
                    Loading inventory...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-headline-md text-ink">Recent orders</h2>
            <p className="text-body-md text-muted">
              {stats?.ordersPaid ?? 0} paid · {stats?.pendingOrders ?? 0} awaiting payment
            </p>
          </div>
        </div>
        {orders.length === 0 ? (
          <div className="rounded-lg border border-line bg-white p-6 text-center text-body-md text-muted">
            No orders yet. Place a test order from the storefront to see it here.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {orders.map((order) => (
              <li
                key={order.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-line bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-mono text-ink">
                    {order.orderNumber}
                  </span>
                  <StatusBadge status={order.status} />
                  <span className="text-body-md text-muted">{order.email}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-body-md text-muted">
                    {formatDate(order.createdAt)} · {order.itemCount}{" "}
                    {order.itemCount === 1 ? "item" : "items"}
                  </span>
                  <span className="font-mono text-mono tabular-nums text-ink">
                    {formatPrice(order.totalCents)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={closeModal}
            className="absolute inset-0 bg-ink/40 animate-fade-in"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-line bg-white p-6 shadow-lift animate-rise-in"
          >
            <div className="flex items-center justify-between">
              <h2
                id="product-modal-title"
                className="font-display text-headline-md text-ink"
              >
                {editing ? "Edit product" : "Add product"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-white text-ink transition-colors hover:bg-surfaceLow"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={submitProduct} className="mt-5 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id="prod-sku"
                  label="SKU"
                  value={form.sku}
                  onChange={(value) => setField("sku", value.toUpperCase())}
                  placeholder="SKU-K12"
                  error={fieldErrors.sku}
                  mono
                  required
                />
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-category" className="font-label text-label text-ink">
                    Category
                  </label>
                  <select
                    id="prod-category"
                    value={form.categorySlug}
                    onChange={(event) => setField("categorySlug", event.target.value)}
                    className="rounded-md border border-line bg-surface px-3 py-2 text-body-md text-ink focus:border-brand focus:outline-none"
                  >
                    {categories.map((entry) => (
                      <option key={entry.id} value={entry.slug}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <FormField
                id="prod-name"
                label="Product name"
                value={form.name}
                onChange={(value) => setField("name", value)}
                placeholder="Stoneware Mixing Bowl Set"
                error={fieldErrors.name}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  id="prod-price"
                  label="Price ($)"
                  value={form.price}
                  onChange={(value) => setField("price", value)}
                  placeholder="52.00"
                  error={fieldErrors.priceCents}
                  type="number"
                  mono
                  required
                />
                <FormField
                  id="prod-stock"
                  label="Stock quantity"
                  value={form.stock}
                  onChange={(value) => setField("stock", value)}
                  placeholder="10"
                  error={fieldErrors.stock}
                  type="number"
                  mono
                  required
                />
              </div>

              <FormField
                id="prod-image"
                label="Image URL (optional)"
                value={form.imageUrl}
                onChange={(value) => setField("imageUrl", value)}
                placeholder="/images/dutch-oven.jpg"
                error={fieldErrors.imageUrl}
                mono
              />

              <FormField
                id="prod-description"
                label="Short description"
                value={form.description}
                onChange={(value) => setField("description", value)}
                placeholder="Enameled cast iron, oven-safe to 500°F"
                error={fieldErrors.description}
              />

              <div className="flex flex-col gap-1">
                <label htmlFor="prod-details" className="font-label text-label text-ink">
                  Full details (optional)
                </label>
                <textarea
                  id="prod-details"
                  value={form.details}
                  onChange={(event) => setField("details", event.target.value)}
                  rows={3}
                  placeholder="Materials, care, and the story of the piece."
                  className="rounded-md border border-line bg-surface px-3 py-2 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-label text-label text-ink">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setField("isActive", event.target.checked)}
                  className="h-4 w-4 rounded-sm border-line text-brand focus:ring-brand"
                />
                Published in the storefront
              </label>

              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-danger/25 bg-dangerSoft px-3 py-2 text-body-md text-[#5c0a06]"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-4 py-2 font-label text-label text-ink transition-colors hover:bg-surfaceLow disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container disabled:opacity-70"
                >
                  {saving ? "Saving..." : "Save product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-white p-5">
      <span className="font-label text-label-sm text-muted">{label}</span>
      <span
        className={`font-mono text-headline tabular-nums ${
          accent ? "text-brand" : "text-ink"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function Th({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      scope="col"
      className={`px-4 py-3 font-label text-label-sm text-muted ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function FormField({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  type = "text",
  mono = false,
  required = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  type?: string;
  mono?: boolean;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-label text-label text-ink">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "0.01" : undefined}
        className={`rounded-md border bg-surface px-3 py-2 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none ${
          error ? "border-danger" : "border-line"
        } ${mono ? "font-mono" : ""}`}
      />
      {error && <p className="text-label-sm text-danger">{error}</p>}
    </div>
  );
}
