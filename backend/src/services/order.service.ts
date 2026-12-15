import { env } from "../config/env.js";
import { getDb, type Queryable } from "../db/index.js";
import {
  ORDER_ITEM_SELECT,
  ORDER_SELECT,
  mapOrder,
  type OrderItemRow,
  type OrderRow,
} from "../db/mappers.js";
import type {
  CheckoutSession,
  Order,
  Pagination,
  ShippingAddress,
} from "../types.js";
import {
  badRequest,
  conflict,
  notFound,
  upstreamError,
} from "../utils/errors.js";
import { newId } from "../utils/crypto.js";
import { findUserById } from "./auth.service.js";
import {
  createPaymentIntent,
  retrievePaymentIntent,
  updatePaymentIntentEmail,
} from "./stripe.service.js";
import type {
  AdminOrderQueryInput,
  ShippingAddressInput,
} from "../validation/schemas.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeShipping(
  input?: Partial<ShippingAddressInput>,
): ShippingAddress | null {
  if (!input?.line1 || !input.city || !input.postalCode) return null;
  return {
    line1: input.line1,
    line2: input.line2 || undefined,
    city: input.city,
    region: input.region || undefined,
    postalCode: input.postalCode,
    country: input.country || "US",
  };
}

async function findOrderRow(
  tx: Queryable,
  idOrNumber: string,
  userId?: string,
  forUpdate = false,
): Promise<OrderRow | null> {
  const isUuid = UUID_PATTERN.test(idOrNumber);
  const params: unknown[] = [isUuid ? idOrNumber : idOrNumber.toUpperCase()];
  let sql = `SELECT ${ORDER_SELECT} FROM orders o
             WHERE ${isUuid ? "o.id = $1" : "o.order_number = $1"}`;
  if (userId) {
    params.push(userId);
    sql += ` AND o.user_id = $${params.length}`;
  }
  if (forUpdate) sql += " FOR UPDATE";
  const rows = await tx.query<OrderRow>(sql, params);
  return rows[0] ?? null;
}

async function loadItemsForOrders(
  db: Queryable,
  orderIds: string[],
): Promise<Map<string, OrderItemRow[]>> {
  const grouped = new Map<string, OrderItemRow[]>();
  if (orderIds.length === 0) return grouped;
  const placeholders = orderIds.map((_, index) => `$${index + 1}`).join(", ");
  const rows = await db.query<OrderItemRow>(
    `SELECT ${ORDER_ITEM_SELECT}
     FROM order_items oi
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id IN (${placeholders})
     ORDER BY oi.created_at ASC`,
    orderIds,
  );
  for (const row of rows) {
    const list = grouped.get(row.order_id) ?? [];
    list.push(row);
    grouped.set(row.order_id, list);
  }
  return grouped;
}

export async function getOrderById(id: string): Promise<Order> {
  const db = await getDb();
  const rows = await db.query<OrderRow>(
    `SELECT ${ORDER_SELECT} FROM orders o WHERE o.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) throw notFound("Order not found.");
  const items = await loadItemsForOrders(db, [row.id]);
  return mapOrder(row, items.get(row.id) ?? []);
}

async function getOrderForUser(
  userId: string,
  idOrNumber: string,
  isAdmin = false,
): Promise<Order> {
  const db = await getDb();
  const row = await findOrderRow(db, idOrNumber, isAdmin ? undefined : userId);
  if (!row) throw notFound("Order not found.");
  if (!isAdmin && row.user_id !== userId) throw notFound("Order not found.");
  const items = await loadItemsForOrders(db, [row.id]);
  return mapOrder(row, items.get(row.id) ?? []);
}

export async function listOrdersForUser(
  userId: string,
  limit = 25,
): Promise<Order[]> {
  const db = await getDb();
  const rows = await db.query<OrderRow>(
    `SELECT ${ORDER_SELECT} FROM orders o
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  const items = await loadItemsForOrders(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => mapOrder(row, items.get(row.id) ?? []));
}

export async function releaseOrderStock(
  tx: Queryable,
  orderId: string,
): Promise<void> {
  await tx.query(
    `UPDATE products p
     SET stock = p.stock + oi.quantity, updated_at = now()
     FROM order_items oi
     WHERE oi.order_id = $1 AND p.id = oi.product_id`,
    [orderId],
  );
}

async function closePendingOrder(
  tx: Queryable,
  orderId: string,
  status: "failed" | "cancelled",
  reason: string,
  paymentStatus: "failed" | "cancelled",
): Promise<void> {
  const rows = await tx.query<{ stock_reserved: boolean }>(
    `SELECT stock_reserved FROM orders WHERE id = $1 AND status = 'pending' FOR UPDATE`,
    [orderId],
  );
  const order = rows[0];
  if (!order) return;
  if (order.stock_reserved) {
    await releaseOrderStock(tx, orderId);
  }
  await tx.query(
    `UPDATE orders
     SET status = $2, stock_reserved = false, payment_error = $3, updated_at = now()
     WHERE id = $1`,
    [orderId, status, reason],
  );
  await tx.query(
    `UPDATE payments
     SET status = $2, failure_message = $3, updated_at = now()
     WHERE order_id = $1 AND status IN ('requires_payment', 'processing')`,
    [orderId, paymentStatus, reason],
  );
}

async function cancelOtherPendingOrders(
  tx: Queryable,
  userId: string,
): Promise<void> {
  const rows = await tx.query<{ id: string }>(
    `SELECT id FROM orders
     WHERE user_id = $1 AND status = 'pending'
     FOR UPDATE`,
    [userId],
  );
  for (const row of rows) {
    await closePendingOrder(
      tx,
      row.id,
      "cancelled",
      "Superseded by a newer checkout.",
      "cancelled",
    );
  }
}

export async function createCheckout(
  userId: string,
  input: { shipping?: Partial<ShippingAddressInput> },
): Promise<CheckoutSession> {
  const user = await findUserById(userId);
  if (!user) throw notFound("Account not found.");

  const email = input.shipping?.email ?? user.email;
  const fullName = input.shipping?.fullName ?? user.full_name;
  const shipping = normalizeShipping(input.shipping);
  const provider = env.stripeMode === "stripe" ? "stripe" : "mock";
  const db = await getDb();

  const reserved = await db.transaction(async (tx) => {
    await cancelOtherPendingOrders(tx, userId);

    const cartRows = await tx.query<{
      item_id: string;
      quantity: number;
      product_id: string;
      name: string;
      sku: string;
      image_url: string | null;
      price_cents: number;
      stock: number;
      is_active: boolean;
    }>(
      `SELECT ci.id AS item_id, ci.quantity,
              p.id AS product_id, p.name, p.sku, p.image_url,
              p.price_cents, p.stock, p.is_active
       FROM cart_items ci
       JOIN carts ca ON ca.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id
       WHERE ca.user_id = $1 AND ca.status = 'active'
       ORDER BY p.id
       FOR UPDATE`,
      [userId],
    );

    if (cartRows.length === 0) {
      throw badRequest("Your cart is empty. Add a few home goods first.");
    }

    let subtotalCents = 0;
    for (const item of cartRows) {
      if (!item.is_active) {
        throw conflict(`${item.name} is no longer available.`, {
          productId: item.product_id,
        });
      }
      if (item.stock < item.quantity) {
        throw conflict(
          item.stock === 0
            ? `${item.name} is out of stock.`
            : `Only ${item.stock} of ${item.name} are available.`,
          {
            productId: item.product_id,
            available: item.stock,
            requested: item.quantity,
          },
        );
      }
      subtotalCents += item.price_cents * item.quantity;
    }

    const shippingCents =
      subtotalCents >= env.freeShippingThresholdCents
        ? 0
        : env.shippingFlatCents;
    const taxCents = Math.round(subtotalCents * env.taxRate);
    const totalCents = subtotalCents + shippingCents + taxCents;

    const orderId = newId();
    const expiresAt = new Date(
      Date.now() + env.checkoutReservationMinutes * 60 * 1000,
    );

    const orderRows = await tx.query<{
      id: string;
      order_number: string;
    }>(
      `INSERT INTO orders
        (id, user_id, status, subtotal_cents, shipping_cents, tax_cents,
         total_cents, currency, email, full_name, shipping_address,
         payment_provider, stock_reserved, expires_at)
       VALUES ($1, $2, 'pending', $3, $4, $5, $6, $7, $8, $9, $10::jsonb,
               $11, true, $12)
       RETURNING id, order_number`,
      [
        orderId,
        userId,
        subtotalCents,
        shippingCents,
        taxCents,
        totalCents,
        env.currency,
        email,
        fullName,
        shipping ? JSON.stringify(shipping) : null,
        provider,
        expiresAt,
      ],
    );
    const order = orderRows[0];
    if (!order) throw new Error("Order creation failed.");

    for (const item of cartRows) {
      const lineTotal = item.price_cents * item.quantity;
      await tx.query(
        `INSERT INTO order_items
          (id, order_id, product_id, product_name, sku, image_url,
           unit_price_cents, quantity, line_total_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          newId(),
          orderId,
          item.product_id,
          item.name,
          item.sku,
          item.image_url,
          item.price_cents,
          item.quantity,
          lineTotal,
        ],
      );
      const updated = await tx.query<{ id: string }>(
        `UPDATE products SET stock = stock - $2, updated_at = now()
         WHERE id = $1 AND stock >= $2 RETURNING id`,
        [item.product_id, item.quantity],
      );
      if (!updated[0]) {
        throw conflict(
          `Only ${item.stock} of ${item.name} are available.`,
          { productId: item.product_id },
        );
      }
    }

    const paymentId = newId();
    await tx.query(
      `INSERT INTO payments
        (id, order_id, provider, status, amount_cents, currency)
       VALUES ($1, $2, $3, 'requires_payment', $4, $5)`,
      [paymentId, orderId, provider, totalCents, env.currency],
    );

    return {
      orderId,
      orderNumber: order.order_number,
      totalCents,
      email,
      paymentId,
    };
  });

  if (env.stripeMode === "stripe") {
    try {
      const intent = await createPaymentIntent({
        orderId: reserved.orderId,
        orderNumber: reserved.orderNumber,
        userId,
        amountCents: reserved.totalCents,
        currency: env.currency,
        email: reserved.email,
      });
      await db.transaction(async (tx) => {
        await tx.query(
          `UPDATE orders SET stripe_payment_intent_id = $2, updated_at = now()
           WHERE id = $1`,
          [reserved.orderId, intent.id],
        );
        await tx.query(
          `UPDATE payments SET provider_payment_id = $2, updated_at = now()
           WHERE id = $1`,
          [reserved.paymentId, intent.id],
        );
      });
      const order = await getOrderById(reserved.orderId);
      return {
        order,
        payment: {
          mode: "stripe",
          clientSecret: intent.clientSecret,
          publishableKey: env.stripePublishableKey || null,
          paymentIntentId: intent.id,
        },
      };
    } catch (error) {
      await closeOrderAfterPaymentSetupFailure(reserved.orderId);
      throw upstreamError(
        "Stripe could not start this payment. Nothing was charged — please try again.",
      );
    }
  }

  const mockIntentId = `mock_pi_${reserved.orderId}`;
  await db.transaction(async (tx) => {
    await tx.query(
      `UPDATE orders SET stripe_payment_intent_id = $2, updated_at = now()
       WHERE id = $1`,
      [reserved.orderId, mockIntentId],
    );
    await tx.query(
      `UPDATE payments SET provider_payment_id = $2, updated_at = now()
       WHERE id = $1`,
      [reserved.paymentId, mockIntentId],
    );
  });
  const order = await getOrderById(reserved.orderId);
  return {
    order,
    payment: {
      mode: "mock",
      clientSecret: `mock_secret_${reserved.orderId}`,
      publishableKey: null,
      paymentIntentId: mockIntentId,
    },
  };
}

async function closeOrderAfterPaymentSetupFailure(orderId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await closePendingOrder(
      tx,
      orderId,
      "failed",
      "Payment session could not be created.",
      "failed",
    );
  });
}

export async function updateOrderShipping(
  userId: string,
  idOrNumber: string,
  input: ShippingAddressInput,
): Promise<Order> {
  const db = await getDb();
  const order = await findOrderRow(db, idOrNumber, userId);
  if (!order) throw notFound("Order not found.");
  if (order.status !== "pending") {
    throw conflict("This order can no longer be updated.", {
      status: order.status,
    });
  }
  const shipping: ShippingAddress = {
    line1: input.line1,
    line2: input.line2 || undefined,
    city: input.city,
    region: input.region || undefined,
    postalCode: input.postalCode,
    country: input.country || "US",
  };
  await db.query(
    `UPDATE orders
     SET email = $2, full_name = $3, shipping_address = $4::jsonb, updated_at = now()
     WHERE id = $1`,
    [order.id, input.email, input.fullName, JSON.stringify(shipping)],
  );
  if (env.stripeMode === "stripe" && order.stripe_payment_intent_id) {
    await updatePaymentIntentEmail(order.stripe_payment_intent_id, input.email);
  }
  return getOrderById(order.id);
}

export async function getUserOrder(
  userId: string,
  idOrNumber: string,
  isAdmin = false,
): Promise<Order> {
  return getOrderForUser(userId, idOrNumber, isAdmin);
}

export async function confirmMockOrder(
  userId: string,
  idOrNumber: string,
): Promise<Order> {
  if (env.stripeMode !== "mock") {
    throw conflict("Mock payments are disabled because Stripe is configured.");
  }
  const order = await getOrderForUser(userId, idOrNumber);
  if (order.status === "paid") return order;
  if (order.status !== "pending") {
    throw conflict("This order is not awaiting payment.", {
      status: order.status,
    });
  }
  return finalizeOrder(
    order.id,
    order.payment.stripePaymentIntentId ?? `mock_pi_${order.id}`,
    { mock: true, confirmedAt: new Date().toISOString() },
  );
}

export async function finalizeOrder(
  orderId: string,
  paymentIntentId: string | null,
  rawPayment?: unknown,
): Promise<Order> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const locked = await tx.query<{ id: string }>(
      `SELECT id FROM orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    if (!locked[0]) throw notFound("Order not found.");
    const rows = await tx.query<OrderRow>(
      `SELECT ${ORDER_SELECT} FROM orders o WHERE o.id = $1`,
      [orderId],
    );
    const order = rows[0];
    if (!order) throw notFound("Order not found.");
    if (order.status !== "pending") return;

    await tx.query(
      `UPDATE orders
       SET status = 'paid', paid_at = now(), payment_error = NULL,
           stock_reserved = true, updated_at = now()
       WHERE id = $1`,
      [orderId],
    );
    await tx.query(
      `UPDATE payments
       SET status = 'succeeded',
           provider_payment_id = COALESCE($2, provider_payment_id),
           raw = COALESCE($3::jsonb, raw),
           updated_at = now()
       WHERE order_id = $1`,
      [
        orderId,
        paymentIntentId,
        rawPayment ? JSON.stringify(rawPayment) : null,
      ],
    );
    await tx.query(
      `DELETE FROM cart_items
       WHERE cart_id IN (
         SELECT id FROM carts WHERE user_id = $1 AND status = 'active'
       )`,
      [order.user_id],
    );
    await tx.query(
      `UPDATE carts SET updated_at = now()
       WHERE user_id = $1 AND status = 'active'`,
      [order.user_id],
    );
  });
  return getOrderById(orderId);
}

export async function finalizeOrderByPaymentIntent(
  paymentIntentId: string,
  paymentStatus = "succeeded",
): Promise<void> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM orders WHERE stripe_payment_intent_id = $1 LIMIT 1`,
    [paymentIntentId],
  );
  const order = rows[0];
  if (!order) return;
  await finalizeOrder(order.id, paymentIntentId, {
    id: paymentIntentId,
    status: paymentStatus,
  });
}

export async function failOrderPayment(
  paymentIntentId: string,
  reason: string,
): Promise<void> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM orders WHERE stripe_payment_intent_id = $1 LIMIT 1`,
    [paymentIntentId],
  );
  const order = rows[0];
  if (!order) return;
  await db.transaction(async (tx) => {
    await closePendingOrder(tx, order.id, "failed", reason, "failed");
  });
}

export async function cancelOrderPayment(
  paymentIntentId: string,
): Promise<void> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM orders WHERE stripe_payment_intent_id = $1 LIMIT 1`,
    [paymentIntentId],
  );
  const order = rows[0];
  if (!order) return;
  await db.transaction(async (tx) => {
    await closePendingOrder(
      tx,
      order.id,
      "cancelled",
      "Payment was cancelled.",
      "cancelled",
    );
  });
}

export async function syncOrderPayment(
  userId: string,
  idOrNumber: string,
): Promise<Order> {
  const order = await getOrderForUser(userId, idOrNumber);
  if (order.status === "paid") return order;
  if (env.stripeMode !== "stripe" || !order.payment.stripePaymentIntentId) {
    return order;
  }
  try {
    const intent = await retrievePaymentIntent(
      order.payment.stripePaymentIntentId,
    );
    if (intent.status === "succeeded") {
      return finalizeOrder(order.id, intent.id, {
        id: intent.id,
        status: intent.status,
      });
    }
    if (intent.status === "canceled") {
      await cancelOrderPayment(intent.id);
      return getOrderById(order.id);
    }
    return order;
  } catch {
    throw upstreamError("Could not confirm the payment with Stripe.");
  }
}

export async function releaseExpiredOrders(): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `SELECT id FROM orders
     WHERE status = 'pending'
       AND stock_reserved = true
       AND expires_at IS NOT NULL
       AND expires_at < now()
     ORDER BY expires_at ASC
     LIMIT 50`,
  );
  let released = 0;
  for (const row of rows) {
    await db.transaction(async (tx) => {
      await closePendingOrder(
        tx,
        row.id,
        "cancelled",
        "Checkout reservation expired.",
        "cancelled",
      );
    });
    released += 1;
  }
  return released;
}

export async function getOrdersForAdmin(
  filters: AdminOrderQueryInput,
): Promise<{ items: Order[]; pagination: Pagination }> {
  const db = await getDb();
  const params: unknown[] = [];
  let where = "";
  if (filters.status) {
    params.push(filters.status);
    where = `WHERE o.status = $${params.length}`;
  }
  const countRows = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders o ${where}`,
    params,
  );
  const total = countRows[0]?.count ?? 0;
  const offset = (filters.page - 1) * filters.limit;
  const rows = await db.query<OrderRow>(
    `SELECT ${ORDER_SELECT} FROM orders o
     ${where}
     ORDER BY o.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, offset],
  );
  const items = await loadItemsForOrders(
    db,
    rows.map((row) => row.id),
  );
  return {
    items: rows.map((row) => mapOrder(row, items.get(row.id) ?? [])),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}
