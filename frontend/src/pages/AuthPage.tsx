import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ApiError } from "../lib/api";

export function AuthPage({ initialMode }: { initialMode: "signin" | "signup" }) {
  const [mode, setMode] = useState(initialMode);
  const { status, user, signIn, signUp } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next");
  const safeNext = next && next.startsWith("/") ? next : null;

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setFieldErrors({});
  }, [initialMode]);

  useEffect(() => {
    if (status === "authenticated" && user) {
      const destination = safeNext ?? (user.role === "admin" ? "/admin" : "/catalog");
      navigate(destination, { replace: true });
    }
  }, [status, user, safeNext, navigate]);

  const switchMode = (nextMode: "signin" | "signup") => {
    setMode(nextMode);
    setError(null);
    setFieldErrors({});
    const target = nextMode === "signin" ? "/signin" : "/signup";
    navigate(`${target}${location.search}`, { replace: true });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      if (mode === "signin") {
        await signIn(email.trim(), password);
        toast("Welcome back to The Home Co.");
      } else {
        await signUp(fullName.trim(), email.trim(), password);
        toast("Your account is ready — happy browsing.");
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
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
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isSignIn = mode === "signin";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-page py-12">
      <section
        aria-labelledby="auth-heading"
        className="flex flex-col gap-5 rounded-lg border border-line bg-white p-6 sm:p-8"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-brand text-white">
            <Icon name="home" size={24} />
          </span>
          <h1 id="auth-heading" className="font-display text-headline-md text-ink">
            {isSignIn ? "Sign in to The Home Co." : "Create your account"}
          </h1>
          <p className="text-body-md text-muted">
            {isSignIn
              ? "Access your saved home goods cart and order history."
              : "Register to save household items and check out with Stripe."}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 rounded-md border border-line bg-surfaceLow p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isSignIn}
            onClick={() => switchMode("signin")}
            className={`rounded-sm py-2 font-label text-label transition-colors ${
              isSignIn
                ? "border border-line bg-white text-ink"
                : "text-muted hover:text-ink"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isSignIn}
            onClick={() => switchMode("signup")}
            className={`rounded-sm py-2 font-label text-label transition-colors ${
              !isSignIn
                ? "border border-line bg-white text-ink"
                : "text-muted hover:text-ink"
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {!isSignIn && (
            <div className="flex flex-col gap-1">
              <label htmlFor="auth-name" className="font-label text-label text-ink">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Alex Rivera"
                required
                className="rounded-md border border-line bg-surface px-3 py-2 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
              />
              {fieldErrors.fullName && (
                <p className="text-label-sm text-danger">{fieldErrors.fullName}</p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="auth-email" className="font-label text-label text-ink">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              className="rounded-md border border-line bg-surface px-3 py-2 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
            />
            {fieldErrors.email && (
              <p className="text-label-sm text-danger">{fieldErrors.email}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="font-label text-label text-ink">
                Password
              </label>
              {isSignIn && (
                <button
                  type="button"
                  onClick={() =>
                    toast("Password reset is not enabled in this demo build.", "info")
                  }
                  className="font-label text-label-sm text-brand hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative flex items-center">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignIn ? "current-password" : "new-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isSignIn ? "Enter your password" : "At least 8 characters"}
                required
                minLength={8}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 pr-11 text-body-md text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 rounded-sm p-1.5 text-muted hover:text-ink"
              >
                <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-label-sm text-danger">{fieldErrors.password}</p>
            )}
            {!isSignIn && (
              <p className="text-label-sm text-muted">
                Use 8–72 characters. Your password is hashed before it is stored.
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-danger/25 bg-dangerSoft px-3 py-2 text-body-md text-[#5c0a06]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-label text-label text-white transition-colors hover:bg-brand-container disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? "Please wait..." : isSignIn ? "Sign in" : "Create account"}
          </button>

          <p className="text-center text-label-sm text-muted">
            {isSignIn ? "New to The Home Co.?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => switchMode(isSignIn ? "signup" : "signin")}
              className="font-label text-brand hover:underline"
            >
              {isSignIn ? "Create an account" : "Sign in"}
            </button>
          </p>
        </form>
      </section>

      <p className="text-center font-mono text-mono-sm text-muted">
        JWT session · POST /api/auth/{isSignIn ? "login" : "register"}
      </p>
      <Link
        to="/catalog"
        className="text-center font-label text-label-sm text-muted hover:text-brand"
      >
        ← Continue browsing without an account
      </Link>
    </div>
  );
}
