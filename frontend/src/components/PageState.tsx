import { Link } from "react-router-dom";
import type { IconName } from "./Icon";
import { Icon } from "./Icon";

export function PageSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
      <p className="font-label text-label-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon = "search-off",
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: {
  icon?: IconName;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surfaceLow px-6 py-12 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white text-muted">
        <Icon name={icon} size={26} />
      </span>
      <h3 className="font-display text-title text-ink">{title}</h3>
      <p className="max-w-md text-body-md text-muted">{description}</p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorPanel({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-lg border border-danger/25 bg-dangerSoft/50 p-6 text-center">
      <h3 className="font-display text-title text-[#5c0a06]">{title}</h3>
      <p className="mt-1 text-body-md text-[#5c0a06]/80">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#5c0a06]/20 bg-white px-4 py-2 font-label text-label text-[#5c0a06]"
        >
          Try again
        </button>
      )}
    </div>
  );
}
