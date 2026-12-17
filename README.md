# The Home Co.

A full-stack household-goods storefront built from the supplied Stitch designs. The app pairs a React + TypeScript storefront with an Express + PostgreSQL API, JWT authentication, a persistent cart, Stripe checkout, order history, and an admin inventory panel.

| Layer | Stack |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, React Router, Tailwind CSS |
| Backend | Node.js, Express, TypeScript, Zod |
| Database | PostgreSQL (`pg`) — or embedded PGlite for zero-setup local development |
| Auth | Short-lived JWT access token + rotating httpOnly refresh cookie |
| Payments | Stripe PaymentIntents / Payment Element — automatic local mock mode without keys |
| Tests | Vitest + Supertest integration suite (18 tests) |

---

## Quick start

Requirements: **Node.js 20+** and npm. No database install is required for local development.

```bash
cd the-home-co
npm install
npm run dev
```

- Storefront: <http://localhost:5173>
- API: <http://localhost:4000>
- Health check: <http://localhost:4000/api/health>

The backend boots an embedded PGlite database in `backend/.pglite`, applies the schema, and seeds six catalog products plus two accounts. The Vite dev server proxies `/api` to the backend.

### Seeded accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@thehomeco.com` | `Admin123!` |
| Customer | `alex.rivera@alder.dev` | `Password123!` |

These are development seed accounts. Change them through environment variables before deploying.

---

## What is implemented

- **Storefront catalog** — hero, category filters, search, sorting, pagination, stock badges, add-to-cart, and a slide-over cart drawer.
- **Product detail** — large imagery, key specs, full details, quantity controls, live stock, and cart totals.
- **Authentication** — sign in and create account tabs, validation feedback, password visibility toggle, session restore via refresh cookie, sign out.
- **Cart** — server-persisted per user, quantity updates with stock enforcement, remove/clear, free-shipping threshold.
- **Checkout** — shipping form, Stripe Payment Element in live mode, a clearly-labelled local mock payment mode when Stripe is not configured, order summary, and reserved stock.
- **Orders** — order history and a receipt/detail page with delivery address, payment status, and retry/sync controls.
- **Admin panel** — revenue/SKU/unit/low-stock metrics, product search and filters, add/edit/archive products, prices and stock, and recent orders.
- **Design system** — Outfit / Work Sans / Fira Code, the supplied green/amber/surface palette, 12px inputs, 20px cards, 1280px canvas, sentence-case voice, and tabular numerals.

The five requested screens map to `/catalog`, `/products/:slug`, `/cart` + `/checkout`, `/signin` + `/signup`, and `/admin`.

---

## Architecture

```
the-home-co/
├── backend/
│   ├── src/
│   │   ├── app.ts                 # Express app, security, routing, errors
│   │   ├── index.ts               # boot, migrations, seed, expiry sweeps
│   │   ├── config/env.ts          # typed environment configuration
│   │   ├── db/                    # pg + PGlite adapter, schema.sql, seed, reset
│   │   ├── middleware/            # JWT auth, role guard, Zod validation
│   │   ├── routes/                # auth, products, cart, checkout, orders, admin, Stripe webhook
│   │   ├── services/              # auth, product, cart, order, Stripe
│   │   ├── utils/                 # JWTs, bcrypt, errors, async handler
│   │   ├── validation/            # Zod request schemas
│   │   ├── app.test.ts            # integration tests
│   │   └── types.ts
│   └── scripts/copy-assets.mjs    # copies schema.sql into dist
├── frontend/
│   ├── public/images/             # local stock product photography
│   └── src/
│       ├── components/            # header, footer, drawer, cards, states
│       ├── context/               # auth, cart, toasts
│       ├── lib/                   # API client, types, formatters
│       └── pages/                 # catalog, product, cart, checkout, auth, orders, admin
├── docker-compose.yml             # optional PostgreSQL 16 for production-like runs
└── package.json                   # npm workspaces + orchestration scripts
```

### Data model

`users` → `refresh_tokens`, `carts` → `cart_items`, `orders` → `order_items`, `payments`, and `products` → `categories`. Stripe webhook IDs are stored in `stripe_events` for idempotency. Money is stored as integer cents everywhere.

### Checkout lifecycle

1. `POST /api/checkout` locks the cart and product rows, validates stock, snapshots line items into a `pending` order, decrements stock, and creates a `payments` row.
2. Live mode creates a Stripe PaymentIntent; mock mode returns a fake client secret.
3. Payment success (`payment_intent.succeeded` webhook or client-side sync/mock confirmation) marks the order `paid`, captures the payment, and clears the cart.
4. Failed, cancelled, or expired orders release reserved stock. A background sweep every minute expires stale 30-minute reservations.

---

## Commands

Run from `the-home-co/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Run API and Vite together |
| `npm run dev:api` | API only (`tsx watch`) |
| `npm run dev:web` | Vite only |
| `npm run build` | Compile the API and build the frontend |
| `npm start` | Serve the built frontend + API from Express on port 4000 |
| `npm test` | Run backend integration tests |
| `npm run db:seed` | Idempotently seed categories, products, and accounts |
| `npm run db:reset` | Drop/rebuild the schema and reseed — **destructive** |

---

## Configuration

Copy the examples and adjust as needed:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

The defaults work out of the box. The most useful backend variables:

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `CLIENT_ORIGIN` | `http://localhost:5173,http://localhost:4173` | Comma-separated CORS origins; same-origin requests are always allowed |
| `DATABASE_URL` | empty | Empty → PGlite; set → PostgreSQL |
| `DATABASE_SSL` | `false` (true in production) | Enable for managed Postgres |
| `PGLITE_DATA_DIR` | `backend/.pglite` | Embedded database directory |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | dev-only values | **Required strong values in production** |
| `ACCESS_TOKEN_TTL` | `30m` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh token lifetime |
| `COOKIE_SECURE` | `false` (true in production) | Secure refresh cookie |
| `AUTO_SEED` | `true` in development | Seed catalog/accounts on boot |
| `TAX_RATE` | `0` | Decimal rate, e.g. `0.0825` |
| `SHIPPING_FLAT_CENTS` | `0` | Shipping below the free threshold |
| `FREE_SHIPPING_THRESHOLD_CENTS` | `7500` | $75 free-delivery threshold |
| `CHECKOUT_RESERVATION_MINUTES` | `30` | Pending order stock reservation |
| `LOW_STOCK_THRESHOLD` | `5` | Admin low-stock cutoff |

Frontend: set `VITE_API_URL` only when the API is on a different origin. By default the app uses same-origin `/api` (proxied in dev).

### PostgreSQL

```bash
docker compose up -d db
```

Then in `backend/.env`:

```env
DATABASE_URL=postgresql://thehomeco:thehomeco@localhost:5432/thehomeco
```

Migrations run automatically on API start. `npm run db:reset` drops and recreates all tables.

### Stripe

Without keys the app automatically uses a local mock payment strategy (clearly labelled in the UI; no card is charged). To use real Stripe test payments:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

Run the Stripe CLI to forward webhooks:

```bash
stripe listen --forward-to localhost:4000/api/stripe/webhook
```

Restart the API. Checkout then renders the Stripe Payment Element. The client also falls back to `POST /api/orders/:id/sync`, which retrieves the PaymentIntent directly, so local checkout works even if the webhook is delayed.

---

## API reference

Base URL: `/api`. Protected routes use `Authorization: Bearer <accessToken>`; the refresh token lives in an httpOnly cookie scoped to `/api/auth`.

### Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | — | Create customer, issue access + refresh tokens |
| POST | `/auth/login` | — | Sign in |
| POST | `/auth/refresh` | cookie | Rotate refresh token, issue new access token |
| POST | `/auth/logout` | cookie | Revoke refresh token and clear cookie |
| GET | `/auth/me` | user | Current profile |

### Catalog

| Method | Path | Description |
| --- | --- | --- |
| GET | `/products` | Search (`search`), filter (`category`, `inStock`), sort, paginate |
| GET | `/products/categories` | Categories in display order |
| GET | `/products/:idOrSlug` | Single product by UUID or slug |

### Cart (authenticated)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/cart` | Current cart with line totals |
| POST | `/cart/items` | Add `{ productId, quantity }`, stock-checked |
| PATCH | `/cart/items/:itemId` | Update quantity |
| DELETE | `/cart/items/:itemId` | Remove item |
| DELETE | `/cart` | Clear cart |

### Checkout & orders

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/checkout/config` | — | Payment mode, currency, shipping/tax config |
| POST | `/checkout` | user | Reserve stock and create a pending order + payment |
| POST | `/stripe/webhook` | Stripe signature | Idempotent PaymentIntent events |
| GET | `/orders` | user | Order history |
| GET | `/orders/:orderId` | user | Order by UUID or `HC-####` |
| PATCH | `/orders/:orderId/shipping` | user | Update pending order delivery details |
| POST | `/orders/:orderId/confirm-mock` | user | Complete a mock payment |
| POST | `/orders/:orderId/sync` | user | Reconcile the Stripe PaymentIntent |

### Admin (`admin` role)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/stats` | SKUs, units, low stock, revenue, pending orders |
| GET | `/admin/products` | Inventory list (`includeInactive`, `lowStock`, search, filters) |
| POST | `/admin/products` | Create product (SKU, price, stock, category, image, specs) |
| PATCH | `/admin/products/:id` | Update any product field |
| DELETE | `/admin/products/:id` | Archive (soft delete) |
| GET | `/admin/orders` | All orders, optionally by status |
| GET | `/admin/orders/:orderId` | Any order detail |

Errors use a consistent envelope:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Only 3 of Woven Seagrass Storage Basket are available.",
    "details": { "available": 3, "requested": 4 },
    "requestId": "…"
  }
}
```

---

## Production

```bash
npm run build   # backend/dist + frontend/dist
npm start       # Express serves the SPA and API on :4000
```

Set at minimum:

```env
NODE_ENV=production
DATABASE_URL=postgresql://…
JWT_ACCESS_SECRET=<strong random value>
JWT_REFRESH_SECRET=<strong random value>
COOKIE_SECURE=true
CLIENT_ORIGIN=https://your-domain.example
```

The API refuses to start in production with the development JWT secrets or without `DATABASE_URL`. Helmet, CORS allow-listing, rate limiting, bcrypt hashing, hashed refresh tokens, Zod validation, and typed SQL parameters are enabled.

---

## Deploy to Render + Neon (free)

This repository includes a [`render.yaml`](render.yaml) Blueprint. One Node web service runs the API and serves the built React app, while Neon provides a persistent PostgreSQL database. Both have free tiers, and the app auto-migrates and seeds on first boot.

> Render's own free PostgreSQL expires after 30 days, which is why this setup uses Neon instead.

1. **Push the repository to GitHub.**

   ```bash
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. **Create a Neon project.** At [neon.tech](https://neon.tech), create a project and copy the **pooled** connection string from *Connect*. It looks like:

   ```env
   postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
   ```

3. **Create the Render Blueprint.** In Render: **New → Blueprint → connect the GitHub repo → Apply**. Render reads `render.yaml`, generates the two JWT secrets, and prompts for the one unset variable: paste the Neon connection string as **`DATABASE_URL`**.

4. **Wait for the first deploy.** Build runs `npm ci --include=dev && npm run build`, then `npm start`. On boot the API applies `schema.sql`, and because `AUTO_SEED=true` it inserts the six catalog products and the two demo accounts. `GET /api/health` should report `engine: postgres`.

5. **Open the service URL** (`https://<service-name>.onrender.com`). Optionally set `CLIENT_ORIGIN` to that URL in *Environment* and redeploy — same-origin API calls already work, so this only documents the origin.

### Optional settings

| Variable | Why |
| --- | --- |
| `ADMIN_PASSWORD` | Set **before the first boot** to replace the published demo password. The seed only creates accounts, so changing it later does not update an existing admin. |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Switch checkout from the labelled local mock to real Stripe test payments. |
| `TAX_RATE`, `SHIPPING_FLAT_CENTS`, `FREE_SHIPPING_THRESHOLD_CENTS` | Adjust checkout economics. |

### Things to know

- Render's free web service sleeps after about 15 minutes without traffic. The next visit takes roughly 30–60 seconds to wake. Neon's free database also autosuspends and resumes in under a second.
- Every deploy is safe: migrations and seeds are idempotent. Pushing to `main` redeploys automatically.
- To reset the demo catalog and orders, run `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` in the Neon SQL editor, then trigger a redeploy in Render to migrate and reseed.
- The demo admin account is public by design so reviewers can explore the inventory panel. If you would rather keep it private, set `ADMIN_PASSWORD` before the first deploy and do not publish the credentials.

---

## Tests

```bash
npm test
```

The suite runs against in-memory PGlite and covers health, catalog search/pagination, validation, registration/login, refresh rotation/logout, cart stock rules and ownership, mock checkout with stock reservation, order privacy, admin authorization, product CRUD/archiving, duplicate SKUs, and checkout configuration.

---

## Notes

- Product imagery in `frontend/public/images/` is local stock photography included for the demo. Replace it with your own licensed assets before launching.
- The visual system follows `stitch_e_commerce_api_platform/the_home_co._design_system.md`; shared tokens live in `frontend/tailwind.config.js`.
- The admin panel is intentionally reachable from the header only for administrators, and its API is guarded by role checks as well.
