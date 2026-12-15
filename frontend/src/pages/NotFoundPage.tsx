import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-page py-20 text-center">
      <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-surfaceLow text-brand">
        <Icon name="home" size={30} />
      </span>
      <p className="mt-4 font-mono text-mono text-muted">404</p>
      <h1 className="mt-1 font-display text-headline-md text-ink">
        This room doesn't exist
      </h1>
      <p className="mx-auto mt-2 max-w-md text-body-md text-muted">
        The page you were looking for may have moved. Let's get you back to the
        household catalog.
      </p>
      <Link
        to="/catalog"
        className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-5 py-2 font-label text-label text-white transition-colors hover:bg-brand-container"
      >
        <Icon name="arrow-left" size={18} />
        Back to catalog
      </Link>
    </div>
  );
}
