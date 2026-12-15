import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/Badges";
import { Icon } from "../components/Icon";
import { EmptyState, ErrorPanel, PageSpinner } from "../components/PageState";
import { ordersApi } from "../lib/api";
import { formatDate, formatPrice, pluralize } from "../lib/format";
import type { Order } from "../lib/types";

export function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ordersApi
      .list()
      .then(setOrders)
      .catch(() => setError("We could not load your order history just now."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSpinner label="Loading your orders..." />;

  return (
    <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-page py-8">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-headline-sm text-ink md:text-headline">
            Your orders
          </h1>
          <p className="mt-1 text-body-md text-muted">
            Receipts, delivery details, and the status of every home goods order.
          </p>
        </div>
        <Link to="/catalog" className="font-label text-label text-brand hover:underline">
          Browse the catalog →
        </Link>
      </div>

      {error ? (
        <ErrorPanel message={error} onRetry={() => window.location.reload()} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon="receipt"
          title="No orders yet"
          description="When you place your first order, it will appear here with its receipt and delivery details."
          actionLabel="Browse the catalog"
          actionTo="/catalog"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => (
            <li
              key={order.id}
              className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-white p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-4">
                <div className="flex -space-x-2">
                  {order.items.slice(0, 3).map((item) => (
                    <img
                      key={item.id}
                      src={item.imageUrl ?? "/images/hero-kitchen.jpg"}
                      alt={item.productName}
                      className="h-12 w-12 rounded-sm border-2 border-white bg-surfaceLow object-cover"
                    />
                  ))}
                  {order.items.length === 0 && (
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-sm bg-surfaceLow text-muted">
                      <Icon name="package" size={20} />
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/orders/${order.id}`}
                      className="font-mono text-mono text-ink hover:text-brand"
                    >
                      {order.orderNumber}
                    </Link>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="mt-1 text-body-md text-muted">
                    {formatDate(order.createdAt)} · {order.itemCount}{" "}
                    {pluralize(order.itemCount, "item")} ·{" "}
                    {formatPrice(order.totalCents)}
                  </p>
                </div>
              </div>
              <Link
                to={`/orders/${order.id}`}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-line bg-white px-4 py-2 font-label text-label text-ink transition-colors hover:bg-surfaceLow"
              >
                View order
                <Icon name="arrow-right" size={16} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
