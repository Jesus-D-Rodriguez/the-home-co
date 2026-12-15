import { formatPrice, stockLabel } from "../lib/format";

export function StockBadge({ stock }: { stock: number }) {
  const tone =
    stock === 0
      ? "bg-dangerSoft text-[#5c0a06]"
      : stock < 5
        ? "bg-surfaceContainer text-muted"
        : "bg-accentSoft text-accentInk";

  return (
    <span
      role="status"
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-1 font-label text-label-sm tabular-nums ${tone}`}
    >
      {stockLabel(stock)}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "paid"
      ? "bg-accentSoft text-accentInk"
      : status === "pending"
        ? "bg-surfaceContainer text-muted"
        : status === "failed"
          ? "bg-dangerSoft text-[#5c0a06]"
          : "bg-surfaceHigh text-muted";

  const label =
    status === "paid"
      ? "Paid"
      : status === "pending"
        ? "Awaiting payment"
        : status === "failed"
          ? "Payment failed"
          : status === "cancelled"
            ? "Cancelled"
            : status;

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 font-label text-label-sm ${tone}`}
    >
      {label}
    </span>
  );
}

export function Price({ cents, className = "" }: { cents: number; className?: string }) {
  return (
    <span className={`font-mono tabular-nums ${className}`}>{formatPrice(cents)}</span>
  );
}
