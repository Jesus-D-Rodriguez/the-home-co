import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { Icon } from "./Icon";

export function Header() {
  const { user, status, isAdmin, signOut } = useAuth();
  const { itemCount, openDrawer } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [term, setTerm] = useState("");

  useEffect(() => {
    if (location.pathname === "/catalog") {
      setTerm(searchParams.get("search") ?? "");
    }
  }, [location.pathname, searchParams]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = term.trim();
    navigate(value ? `/catalog?search=${encodeURIComponent(value)}` : "/catalog");
  };

  const nextPath = `${location.pathname}${location.search}`;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-3 px-page py-3.5 md:gap-4">
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 rounded-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          aria-label="The Home Co. home"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-brand text-white">
            <Icon name="home" size={20} />
          </span>
          <span className="font-display text-title tracking-tight">The Home Co.</span>
        </Link>

        <form
          role="search"
          onSubmit={submitSearch}
          className="order-3 flex w-full items-center rounded-md border border-line bg-white transition-colors duration-120 focus-within:border-brand md:order-none md:w-auto md:max-w-md md:flex-1"
        >
          <span className="pl-3 text-muted">
            <Icon name="search" size={18} />
          </span>
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            aria-label="Search household items"
            placeholder="Search cookware, towels, lamps..."
            className="w-full border-0 bg-transparent px-2 py-2 text-body-md text-ink placeholder:text-muted/80 focus:outline-none focus:ring-0"
          />
          <button
            type="submit"
            className="mr-1 rounded-sm bg-surfaceContainer px-3 py-1.5 font-label text-label-sm text-ink transition-colors duration-120 hover:bg-surfaceHigh"
          >
            Search
          </button>
        </form>

        <nav aria-label="Primary actions" className="flex items-center gap-1.5">
          {isAdmin && (
            <Link
              to="/admin"
              className="hidden items-center gap-1.5 rounded-md px-3 py-2 font-label text-label text-muted transition-colors duration-120 hover:bg-surfaceLow hover:text-ink sm:inline-flex"
            >
              <Icon name="inventory" size={18} />
              Admin
            </Link>
          )}

          {status === "loading" ? (
            <span
              aria-label="Loading account"
              className="h-9 w-9 animate-pulse rounded-full bg-surfaceContainer"
            />
          ) : user ? (
            <div className="flex items-center gap-1">
              <Link
                to="/orders"
                title={user.fullName}
                className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-2.5 py-2 text-ink transition-colors duration-120 hover:bg-surfaceLow"
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-white">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[9rem] truncate font-label text-label sm:inline">
                  {user.fullName.split(" ")[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors duration-120 hover:bg-surfaceLow hover:text-ink"
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          ) : (
            <Link
              to={`/signin?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-line bg-white px-3 py-2 font-label text-label text-ink transition-colors duration-120 hover:bg-surfaceLow"
            >
              Sign in
            </Link>
          )}

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open shopping cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md bg-brand px-3 py-2 font-label text-label text-white transition-colors duration-120 hover:bg-brand-container"
          >
            <Icon name="bag" size={18} />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 font-mono text-label-sm tabular-nums text-brand">
              {itemCount}
            </span>
          </button>
        </nav>
      </div>
    </header>
  );
}
