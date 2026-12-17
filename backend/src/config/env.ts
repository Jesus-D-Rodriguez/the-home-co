import "dotenv/config";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(here, "..", "..");

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const isProduction = nodeEnv === "production";
const isTest = nodeEnv === "test";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
const stripePublishableKey = process.env.STRIPE_PUBLISHABLE_KEY?.trim() ?? "";
const forcedStripeMode = process.env.STRIPE_MODE?.trim().toLowerCase();

export const env = {
  nodeEnv,
  isProduction,
  isTest,
  port: int(process.env.PORT, 4000),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? "http://localhost:5173,http://localhost:4173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  // Tests always run against in-memory PGlite so they never touch a real database.
  databaseUrl: isTest ? null : (process.env.DATABASE_URL?.trim() || null),
  databaseSsl: bool(process.env.DATABASE_SSL, isProduction),
  pgliteDataDir:
    process.env.PGLITE_DATA_DIR?.trim() ||
    (isTest ? "memory://" : path.join(backendRoot, ".pglite")),

  accessTokenSecret:
    process.env.JWT_ACCESS_SECRET?.trim() ||
    "dev-only-access-secret-change-me-in-production-1b5e3a",
  refreshTokenSecret:
    process.env.JWT_REFRESH_SECRET?.trim() ||
    "dev-only-refresh-secret-change-me-in-production-92d5a8",
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL?.trim() || "30m",
  refreshTokenTtlDays: int(process.env.REFRESH_TOKEN_TTL_DAYS, 7),
  cookieSecure: bool(process.env.COOKIE_SECURE, isProduction),
  bcryptRounds: int(process.env.BCRYPT_ROUNDS, isTest ? 4 : 10),

  autoSeed: bool(process.env.AUTO_SEED, !isProduction),
  adminEmail: (process.env.ADMIN_EMAIL ?? "admin@thehomeco.com").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "Admin123!",
  adminName: process.env.ADMIN_NAME ?? "Mara Whitfield",
  demoCustomerEmail: (
    process.env.DEMO_CUSTOMER_EMAIL ?? "alex.rivera@alder.dev"
  ).toLowerCase(),
  demoCustomerPassword: process.env.DEMO_CUSTOMER_PASSWORD ?? "Password123!",
  demoCustomerName: process.env.DEMO_CUSTOMER_NAME ?? "Alex Rivera",

  stripeSecretKey,
  stripePublishableKey,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "",
  stripeMode:
    forcedStripeMode === "mock" || !stripeSecretKey || !stripePublishableKey
      ? ("mock" as const)
      : ("stripe" as const),

  taxRate: Number.parseFloat(process.env.TAX_RATE ?? "0") || 0,
  shippingFlatCents: int(process.env.SHIPPING_FLAT_CENTS, 0),
  freeShippingThresholdCents: int(
    process.env.FREE_SHIPPING_THRESHOLD_CENTS,
    7500,
  ),
  checkoutReservationMinutes: int(process.env.CHECKOUT_RESERVATION_MINUTES, 30),
  lowStockThreshold: int(process.env.LOW_STOCK_THRESHOLD, 5),
  currency: (process.env.CURRENCY ?? "usd").toLowerCase(),
  frontendDistPath:
    process.env.FRONTEND_DIST_PATH?.trim() ||
    path.resolve(backendRoot, "..", "frontend", "dist"),
} as const;

if (isProduction) {
  const weakSecrets =
    env.accessTokenSecret.includes("dev-only") ||
    env.refreshTokenSecret.includes("dev-only");
  if (weakSecrets) {
    throw new Error(
      "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set to strong values in production.",
    );
  }
  if (!env.databaseUrl) {
    throw new Error("DATABASE_URL is required in production.");
  }
}

export type StripeMode = typeof env.stripeMode;
