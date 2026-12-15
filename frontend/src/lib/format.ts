const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatPrice(cents: number): string {
  return money.format(cents / 100);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function pluralize(count: number, single: string, plural?: string): string {
  return count === 1 ? single : plural ?? `${single}s`;
}

export function stockLabel(stock: number): string {
  if (stock === 0) return "Sold out";
  if (stock < 5) return `${stock} left`;
  return `${stock} in stock`;
}

export function orderStatusLabel(status: string): string {
  switch (status) {
    case "paid":
      return "Paid";
    case "pending":
      return "Awaiting payment";
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Payment failed";
    default:
      return status;
  }
}
