import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="mt-section border-t border-line bg-surfaceLow">
      <div className="mx-auto flex max-w-page flex-col items-center justify-between gap-3 px-page py-6 sm:flex-row">
        <p className="text-body-md text-muted">
          The Home Co. · Everyday Household &amp; Kitchen Essentials
        </p>
        <div className="flex items-center gap-4 font-mono text-mono-sm text-muted">
          <Link to="/catalog" className="transition-colors hover:text-brand">
            Catalog
          </Link>
          <span aria-hidden="true">·</span>
          <span>REST API · JWT Auth · Stripe Checkout</span>
        </div>
      </div>
    </footer>
  );
}
