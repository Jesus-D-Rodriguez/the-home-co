import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "./app.js";
import { closeDb, getDb, migrate } from "./db/index.js";
import { seedDatabase } from "./db/seed-data.js";

let app: Express;

const DEMO = { email: "alex.rivera@alder.dev", password: "Password123!" };
const ADMIN = { email: "admin@thehomeco.com", password: "Admin123!" };

async function login(
  credentials: { email: string; password: string },
  agent?: ReturnType<typeof request.agent>,
) {
  const client = agent ?? request(app);
  const response = await client
    .post("/api/auth/login")
    .send(credentials)
    .expect(200);
  return {
    token: response.body.accessToken as string,
    user: response.body.user as { id: string; role: string; email: string },
  };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  await migrate();
  await seedDatabase();
  app = createApp({ serveFrontend: false });
}, 90_000);

afterAll(async () => {
  await closeDb();
});

describe("health and catalog", () => {
  it("reports the database engine and mock payments", async () => {
    const response = await request(app).get("/api/health").expect(200);
    expect(response.body.status).toBe("ok");
    expect(response.body.engine).toBe("pglite");
    expect(response.body.stripeMode).toBe("mock");
  });

  it("lists the seeded catalog and supports search", async () => {
    const all = await request(app).get("/api/products").expect(200);
    expect(all.body.products).toHaveLength(6);
    expect(all.body.products[0]).toHaveProperty("priceCents");

    const search = await request(app)
      .get("/api/products?search=waffle")
      .expect(200);
    expect(search.body.products).toHaveLength(1);
    expect(search.body.products[0].sku).toBe("SKU-B04");

    const category = await request(app)
      .get("/api/products?category=lighting")
      .expect(200);
    expect(category.body.products).toHaveLength(1);
    expect(category.body.products[0].name).toBe("Brushed Brass Table Lamp");
  });

  it("returns a product by slug and a 404 for missing products", async () => {
    const product = await request(app)
      .get("/api/products/dutch-oven-5qt")
      .expect(200);
    expect(product.body.product.sku).toBe("SKU-K01");

    await request(app).get("/api/products/does-not-exist").expect(404);
  });

  it("lists categories", async () => {
    const response = await request(app)
      .get("/api/products/categories")
      .expect(200);
    expect(response.body.categories.map((entry: { slug: string }) => entry.slug)).toEqual([
      "kitchen",
      "bath-linen",
      "storage",
      "lighting",
    ]);
  });
});

describe("authentication", () => {
  it("rejects invalid payloads with field details", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "A", email: "not-an-email", password: "short" })
      .expect(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });

  it("registers, exposes /me, and rejects duplicates", async () => {
    const email = `test-${Date.now()}@thehomeco.test`;
    const agent = request.agent(app);
    const registered = await agent
      .post("/api/auth/register")
      .send({ fullName: "Test Shopper", email, password: "Password123!" })
      .expect(201);
    expect(registered.body.user.email).toBe(email);
    expect(registered.body.user.role).toBe("customer");
    expect(typeof registered.body.accessToken).toBe("string");

    const me = await agent
      .get("/api/auth/me")
      .set(auth(registered.body.accessToken))
      .expect(200);
    expect(me.body.user.fullName).toBe("Test Shopper");

    const refresh = await agent.post("/api/auth/refresh").expect(200);
    expect(refresh.body.user.email).toBe(email);

    await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Test Shopper", email, password: "Password123!" })
      .expect(409);
  });

  it("rejects bad credentials and protected routes without a token", async () => {
    await request(app)
      .post("/api/auth/login")
      .send({ email: DEMO.email, password: "WrongPassword!" })
      .expect(401);
    await request(app).get("/api/cart").expect(401);
  });

  it("rotates refresh tokens and revokes them on logout", async () => {
    const agent = request.agent(app);
    await login(DEMO, agent);
    const refreshed = await agent.post("/api/auth/refresh").expect(200);
    expect(refreshed.body.user.email).toBe(DEMO.email);

    await agent.post("/api/auth/logout").expect(200);
    await agent.post("/api/auth/refresh").expect(401);
  });
});

describe("cart", () => {
  it("adds, updates, and removes items with stock checks", async () => {
    const email = `cart-${Date.now()}@thehomeco.test`;
    const registered = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Cart Tester", email, password: "Password123!" })
      .expect(201);
    const token = registered.body.accessToken as string;

    const catalog = await request(app).get("/api/products").expect(200);
    const basket = catalog.body.products.find(
      (product: { sku: string }) => product.sku === "SKU-S12",
    );

    const empty = await request(app).get("/api/cart").set(auth(token)).expect(200);
    expect(empty.body.cart.itemCount).toBe(0);

    const added = await request(app)
      .post("/api/cart/items")
      .set(auth(token))
      .send({ productId: basket.id, quantity: 2 })
      .expect(201);
    expect(added.body.cart.itemCount).toBe(2);
    expect(added.body.cart.subtotalCents).toBe(basket.priceCents * 2);

    const itemId = added.body.cart.items[0].id;
    const updated = await request(app)
      .patch(`/api/cart/items/${itemId}`)
      .set(auth(token))
      .send({ quantity: 1 })
      .expect(200);
    expect(updated.body.cart.itemCount).toBe(1);

    const overStock = await request(app)
      .patch(`/api/cart/items/${itemId}`)
      .set(auth(token))
      .send({ quantity: 99 })
      .expect(409);
    expect(overStock.body.error.code).toBe("INSUFFICIENT_STOCK");

    const removed = await request(app)
      .delete(`/api/cart/items/${itemId}`)
      .set(auth(token))
      .expect(200);
    expect(removed.body.cart.itemCount).toBe(0);
  });

  it("does not let customers touch another cart item", async () => {
    const agentA = request.agent(app);
    const a = await login(DEMO, agentA);
    const catalog = await request(app).get("/api/products").expect(200);
    const product = catalog.body.products[0];

    const added = await request(app)
      .post("/api/cart/items")
      .set(auth(a.token))
      .send({ productId: product.id, quantity: 1 })
      .expect(201);
    const itemId = added.body.cart.items[0].id;

    const email = `other-${Date.now()}@thehomeco.test`;
    const other = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Other Shopper", email, password: "Password123!" })
      .expect(201);

    await request(app)
      .delete(`/api/cart/items/${itemId}`)
      .set(auth(other.body.accessToken))
      .expect(404);

    await request(app)
      .delete(`/api/cart/items/${itemId}`)
      .set(auth(a.token))
      .expect(200);
  });
});

describe("checkout and orders", () => {
  it("reserves stock, completes a mock payment, and empties the cart", async () => {
    const agent = request.agent(app);
    const session = await login(DEMO, agent);

    const catalog = await request(app).get("/api/products").expect(200);
    const oven = catalog.body.products.find(
      (product: { sku: string }) => product.sku === "SKU-K01",
    );
    const stockBefore = oven.stock as number;

    await request(app)
      .post("/api/cart/items")
      .set(auth(session.token))
      .send({ productId: oven.id, quantity: 1 })
      .expect(201);

    const checkout = await agent
      .post("/api/checkout")
      .set(auth(session.token))
      .send({
        shipping: {
          email: DEMO.email,
          fullName: "Alex Rivera",
          line1: "418 Alder Street",
          city: "Portland",
          region: "OR",
          postalCode: "97204",
          country: "US",
        },
      })
      .expect(201);

    expect(checkout.body.payment.mode).toBe("mock");
    expect(checkout.body.order.status).toBe("pending");
    expect(checkout.body.order.totalCents).toBe(oven.priceCents);
    expect(checkout.body.order.items).toHaveLength(1);

    const reserved = await request(app)
      .get("/api/products/dutch-oven-5qt")
      .expect(200);
    expect(reserved.body.product.stock).toBe(stockBefore - 1);

    const paid = await request(app)
      .post(`/api/orders/${checkout.body.order.id}/confirm-mock`)
      .set(auth(session.token))
      .expect(200);
    expect(paid.body.order.status).toBe("paid");
    expect(paid.body.order.paidAt).toBeTruthy();

    const cart = await request(app)
      .get("/api/cart")
      .set(auth(session.token))
      .expect(200);
    expect(cart.body.cart.itemCount).toBe(0);

    const orders = await request(app)
      .get("/api/orders")
      .set(auth(session.token))
      .expect(200);
    expect(orders.body.orders[0].orderNumber).toMatch(/^HC-\d{4}$/);
  });

  it("rejects an empty cart at checkout", async () => {
    const email = `empty-${Date.now()}@thehomeco.test`;
    const registered = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Empty Cart", email, password: "Password123!" })
      .expect(201);

    const response = await request(app)
      .post("/api/checkout")
      .set(auth(registered.body.accessToken))
      .send({})
      .expect(400);
    expect(response.body.error.message).toMatch(/cart is empty/i);
  });

  it("prevents access to another customer's order", async () => {
    const admin = await login(ADMIN);
    const orders = await request(app)
      .get("/api/admin/orders")
      .set(auth(admin.token))
      .expect(200);
    const orderId = orders.body.orders[0].id as string;

    const email = `peek-${Date.now()}@thehomeco.test`;
    const other = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Nosy Shopper", email, password: "Password123!" })
      .expect(201);

    await request(app)
      .get(`/api/orders/${orderId}`)
      .set(auth(other.body.accessToken))
      .expect(404);
  });
});

describe("cors", () => {
  it("allows the app's own origin and rejects unknown origins", async () => {
    const sameOrigin = await request(app)
      .get("/api/health")
      .set("Host", "localhost:4000")
      .set("Origin", "http://localhost:4000")
      .expect(200);
    expect(sameOrigin.body.status).toBe("ok");

    const allowed = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173")
      .expect(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );

    const blocked = await request(app)
      .get("/api/health")
      .set("Origin", "http://evil.example")
      .expect(403);
    expect(blocked.body.error.code).toBe("FORBIDDEN");
  });
});

describe("admin inventory", () => {
  it("blocks customers from admin endpoints", async () => {
    const session = await login(DEMO);
    const response = await request(app)
      .get("/api/admin/stats")
      .set(auth(session.token))
      .expect(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("returns metrics and manages products end to end", async () => {
    const session = await login(ADMIN);

    const stats = await request(app)
      .get("/api/admin/stats")
      .set(auth(session.token))
      .expect(200);
    expect(stats.body.stats.totalSkus).toBe(6);
    expect(stats.body.stats.lowStockCount).toBe(2);

    const sku = `SKU-T${Date.now().toString().slice(-5)}`;
    const created = await request(app)
      .post("/api/admin/products")
      .set(auth(session.token))
      .send({
        sku,
        name: "Test Stoneware Bowl",
        description: "A test bowl",
        categorySlug: "kitchen",
        priceCents: 3200,
        stock: 4,
        imageUrl: "/images/dutch-oven.jpg",
        isActive: true,
      })
      .expect(201);
    expect(created.body.product.sku).toBe(sku);
    expect(created.body.product.category.slug).toBe("kitchen");

    const productId = created.body.product.id as string;
    const updated = await request(app)
      .patch(`/api/admin/products/${productId}`)
      .set(auth(session.token))
      .send({ priceCents: 3500, stock: 9, name: "Test Stoneware Bowl Set" })
      .expect(200);
    expect(updated.body.product.priceCents).toBe(3500);
    expect(updated.body.product.stock).toBe(9);

    const lowStock = await request(app)
      .get("/api/admin/products?lowStock=true")
      .set(auth(session.token))
      .expect(200);
    expect(
      lowStock.body.products.every((product: { stock: number }) => product.stock < 5),
    ).toBe(true);

    await request(app)
      .delete(`/api/admin/products/${productId}`)
      .set(auth(session.token))
      .expect(200);

    await request(app)
      .get(`/api/products/${updated.body.product.slug}`)
      .expect(404);

    const adminList = await request(app)
      .get("/api/admin/products?includeInactive=true")
      .set(auth(session.token))
      .expect(200);
    const archived = adminList.body.products.find(
      (product: { id: string }) => product.id === productId,
    );
    expect(archived.isActive).toBe(false);
  });

  it("validates product payloads and duplicate SKUs", async () => {
    const session = await login(ADMIN);
    await request(app)
      .post("/api/admin/products")
      .set(auth(session.token))
      .send({ name: "Missing everything else" })
      .expect(400);

    const duplicate = await request(app)
      .post("/api/admin/products")
      .set(auth(session.token))
      .send({
        sku: "SKU-K01",
        name: "Duplicate Dutch Oven",
        categorySlug: "kitchen",
        priceCents: 1000,
        stock: 1,
      })
      .expect(409);
    expect(duplicate.body.error.code).toBe("CONFLICT");
  });

  it("exposes checkout configuration", async () => {
    const response = await request(app).get("/api/checkout/config").expect(200);
    expect(response.body.mode).toBe("mock");
    expect(response.body.freeShippingThresholdCents).toBe(7500);
    expect(response.body).toHaveProperty("shippingFlatCents");
  });
});
