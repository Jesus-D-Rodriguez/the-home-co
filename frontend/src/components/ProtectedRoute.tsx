import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { PageSpinner } from "./PageState";

export function ProtectedRoute({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
}) {
  const { user, status, isAdmin } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <PageSpinner label="Checking your session..." />;
  }

  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />;
  }

  if (adminOnly && !isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-page py-16">
        <div className="rounded-lg border border-line bg-white p-8 text-center">
          <h1 className="font-display text-headline-md text-ink">Administrator access required</h1>
          <p className="mt-2 text-body-md text-muted">
            This area is limited to The Home Co. staff. You are signed in as a
            customer account.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
