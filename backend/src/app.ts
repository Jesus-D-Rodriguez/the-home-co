import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { databaseInfo, getDb } from "./db/index.js";
import { ApiError } from "./utils/errors.js";
import { authRouter } from "./routes/auth.routes.js";
import { productsRouter } from "./routes/products.routes.js";
import { cartRouter } from "./routes/cart.routes.js";
import { ordersRouter } from "./routes/orders.routes.js";
import { checkoutRouter } from "./routes/checkout.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { stripeWebhookRouter } from "./routes/stripe-webhook.routes.js";
import { zodDetails } from "./middleware/validate.js";
import { authenticate } from "./middleware/auth.js";

export interface CreateAppOptions {
  serveFrontend?: boolean;
}

const cspDirectives = {
  defaultSrc: ["'self'"],
  baseUri: ["'self'"],
  scriptSrc: ["'self'", "https://js.stripe.com"],
  styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
  imgSrc: ["'self'", "data:", "https:"],
  connectSrc: ["'self'", "https://api.stripe.com", "https://*.stripe.com"],
  frameSrc: ["https://js.stripe.com", "https://hooks.stripe.com"],
  objectSrc: ["'none'"],
  formAction: ["'self'"],
};

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  app.disable("x-powered-by");
  if (env.isProduction) app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: env.isProduction
        ? { directives: cspDirectives }
        : false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  // Browser-initiated same-origin requests still carry an Origin header. Treat
  // those as non-CORS so the allowlist never rejects the app's own origin.
  app.use((req, _res, next) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && host) {
      try {
        if (new URL(origin).host === host) delete req.headers.origin;
      } catch {
        // Malformed Origin headers fall through to the CORS allowlist.
      }
    }
    next();
  });

  app.use(
    "/api",
    cors({
      origin(origin, callback) {
        if (!origin || env.clientOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new ApiError(403, "FORBIDDEN", "Origin is not allowed."));
      },
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Stripe-Signature"],
      maxAge: 600,
    }),
  );

  app.use((req, res, next) => {
    const id = req.headers["x-request-id"]?.toString() || randomUUID();
    res.locals.requestId = id;
    res.setHeader("X-Request-Id", id);
    next();
  });

  if (!env.isTest) {
    app.use(morgan(env.isProduction ? "combined" : "dev"));
  }

  // Stripe needs the unparsed request body to verify signatures.
  app.use("/api/stripe", stripeWebhookRouter);

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());
  app.use(authenticate);

  const limiterOptions = {
    windowMs: 15 * 60 * 1000,
    standardHeaders: true as const,
    legacyHeaders: false,
    skip: (req: Request) =>
      env.isTest ||
      req.path === "/stripe/webhook" ||
      req.path.startsWith("/health"),
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please wait a moment and try again.",
        },
      });
    },
  };

  const apiLimiter = rateLimit({ ...limiterOptions, limit: 800 });
  const authLimiter = rateLimit({
    ...limiterOptions,
    limit: 40,
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many sign-in attempts. Please try again later.",
        },
      });
    },
  });

  app.use("/api", apiLimiter);
  app.use("/api/auth/login", authLimiter);
  app.use("/api/auth/register", authLimiter);
  app.use("/api/auth/refresh", authLimiter);

  app.get(
    "/api/health",
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const db = await getDb();
        await db.query("SELECT 1");
        const info = await databaseInfo();
        res.json({
          status: "ok",
          service: "the-home-co-api",
          engine: info.engine,
          stripeMode: env.stripeMode,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  app.use("/api/auth", authRouter);
  app.use("/api/products", productsRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/checkout", checkoutRouter);
  app.use("/api/admin", adminRouter);

  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "API route not found." },
    });
  });

  const indexHtml = path.join(env.frontendDistPath, "index.html");
  if (options.serveFrontend !== false && existsSync(indexHtml)) {
    app.use(
      express.static(env.frontendDistPath, {
        index: false,
        maxAge: env.isProduction ? "1h" : 0,
      }),
    );
    app.get("*", (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith("/api")) {
        next();
        return;
      }
      res.sendFile(indexHtml);
    });
  } else {
    app.get("/", (_req: Request, res: Response) => {
      res.json({
        name: "The Home Co. API",
        status: "running",
        documentation: "/api/health",
      });
    });
  }

  app.use((req: Request, res: Response) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: `No route for ${req.method} ${req.path}.` },
    });
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    const requestId = res.locals.requestId as string | undefined;

    if (error instanceof ApiError) {
      res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
          requestId,
        },
      });
      return;
    }

    if (error instanceof ZodError) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the highlighted fields and try again.",
          details: zodDetails(error),
          requestId,
        },
      });
      return;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      (error as { type?: string }).type === "entity.parse.failed"
    ) {
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request body must be valid JSON.",
          requestId,
        },
      });
      return;
    }

    const pgCode =
      typeof error === "object" && error !== null
        ? (error as { code?: string }).code
        : undefined;
    if (pgCode === "23505") {
      res.status(409).json({
        error: {
          code: "CONFLICT",
          message: "That value is already in use.",
          requestId,
        },
      });
      return;
    }

    if (!env.isTest) {
      console.error(`[${requestId}] Unhandled error on ${req.method} ${req.path}:`, error);
    }
    res.status(500).json({
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong on our side. Please try again.",
        requestId,
      },
    });
  });

  return app;
}
