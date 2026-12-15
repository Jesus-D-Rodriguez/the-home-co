import { getDb, type Queryable } from "../db/index.js";
import {
  insufficientStock,
  notFound,
} from "../utils/errors.js";
import { newId } from "../utils/crypto.js";
import type { Cart, CartItem } from "../types.js";

interface CartRow extends Record<string, unknown> {
  id: string;
  user_id: string;
  status: string;
}

interface CartItemRow extends Record<string, unknown> {
  id: string;
  quantity: number;
  product_id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  stock: number;
  image_url: string | null;
  category_id: string;
  category_slug: string;
  category_name: string;
  category_description: string | null;
}

async function findActiveCart(
  db: Queryable,
  userId: string,
  forUpdate = false,
): Promise<CartRow | null> {
  const rows = await db.query<CartRow>(
    `SELECT id, user_id, status FROM carts
     WHERE user_id = $1 AND status = 'active'
     LIMIT 1 ${forUpdate ? "FOR UPDATE" : ""}`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function getOrCreateCartId(userId: string): Promise<string> {
  const db = await getDb();
  const existing = await findActiveCart(db, userId);
  if (existing) return existing.id;

  await db.query(
    `INSERT INTO carts (id, user_id, status) VALUES ($1, $2, 'active')
     ON CONFLICT DO NOTHING`,
    [newId(), userId],
  );
  const created = await findActiveCart(db, userId);
  if (!created) throw new Error("Unable to create a shopping cart.");
  return created.id;
}

async function loadCartItems(
  db: Queryable,
  cartId: string,
): Promise<CartItem[]> {
  const rows = await db.query<CartItemRow>(
    `SELECT ci.id, ci.quantity,
            p.id AS product_id, p.sku, p.slug, p.name, p.description,
            p.price_cents, p.stock, p.image_url,
            c.id AS category_id, c.slug AS category_slug,
            c.name AS category_name, c.description AS category_description
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id AND p.is_active = true
     JOIN categories c ON c.id = p.category_id
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC`,
    [cartId],
  );

  return rows.map((row) => ({
    id: row.id,
    quantity: row.quantity,
    lineTotalCents: row.price_cents * row.quantity,
    product: {
      id: row.product_id,
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      description: row.description,
      priceCents: row.price_cents,
      stock: row.stock,
      imageUrl: row.image_url,
      category: {
        id: row.category_id,
        slug: row.category_slug,
        name: row.category_name,
        description: row.category_description,
      },
    },
  }));
}

export async function getCartForUser(userId: string): Promise<Cart> {
  const cartId = await getOrCreateCartId(userId);
  const db = await getDb();
  const items = await loadCartItems(db, cartId);
  return {
    id: cartId,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
  };
}

export async function addItemToCart(
  userId: string,
  productId: string,
  quantity: number,
): Promise<Cart> {
  const cartId = await getOrCreateCartId(userId);
  const db = await getDb();

  await db.transaction(async (tx) => {
    const productRows = await tx.query<{
      id: string;
      name: string;
      stock: number;
      is_active: boolean;
    }>(
      `SELECT id, name, stock, is_active FROM products WHERE id = $1 FOR UPDATE`,
      [productId],
    );
    const product = productRows[0];
    if (!product || !product.is_active) throw notFound("Product not found.");

    const existingRows = await tx.query<{ id: string; quantity: number }>(
      `SELECT id, quantity FROM cart_items
       WHERE cart_id = $1 AND product_id = $2 FOR UPDATE`,
      [cartId, productId],
    );
    const existing = existingRows[0];
    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    if (nextQuantity > product.stock) {
      throw insufficientStock(
        product.stock === 0
          ? `${product.name} is out of stock.`
          : `Only ${product.stock} of ${product.name} are available.`,
        { available: product.stock, requested: nextQuantity },
      );
    }

    if (existing) {
      await tx.query(
        `UPDATE cart_items SET quantity = $1, updated_at = now() WHERE id = $2`,
        [nextQuantity, existing.id],
      );
    } else {
      await tx.query(
        `INSERT INTO cart_items (id, cart_id, product_id, quantity)
         VALUES ($1, $2, $3, $4)`,
        [newId(), cartId, productId, quantity],
      );
    }
    await tx.query(`UPDATE carts SET updated_at = now() WHERE id = $1`, [cartId]);
  });

  const items = await loadCartItems(db, cartId);
  return {
    id: cartId,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
  };
}

export async function updateCartItemQuantity(
  userId: string,
  itemId: string,
  quantity: number,
): Promise<Cart> {
  const db = await getDb();
  const cartId = await getOrCreateCartId(userId);

  await db.transaction(async (tx) => {
    const rows = await tx.query<{
      item_id: string;
      product_id: string;
      stock: number;
      is_active: boolean;
      name: string;
      quantity: number;
    }>(
      `SELECT ci.id AS item_id, ci.product_id, ci.quantity, p.stock, p.is_active, p.name
       FROM cart_items ci
       JOIN carts ca ON ca.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id
       WHERE ci.id = $1 AND ca.id = $2 AND ca.user_id = $3 AND ca.status = 'active'
       FOR UPDATE`,
      [itemId, cartId, userId],
    );
    const item = rows[0];
    if (!item || !item.is_active) throw notFound("Cart item not found.");
    if (quantity > item.stock) {
      throw insufficientStock(
        `Only ${item.stock} of ${item.name} are available.`,
        { available: item.stock, requested: quantity },
      );
    }
    await tx.query(
      `UPDATE cart_items SET quantity = $1, updated_at = now() WHERE id = $2`,
      [quantity, itemId],
    );
    await tx.query(`UPDATE carts SET updated_at = now() WHERE id = $1`, [cartId]);
  });

  const items = await loadCartItems(db, cartId);
  return {
    id: cartId,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
  };
}

export async function removeCartItem(
  userId: string,
  itemId: string,
): Promise<Cart> {
  const db = await getDb();
  const cartId = await getOrCreateCartId(userId);
  const rows = await db.query<{ id: string }>(
    `DELETE FROM cart_items ci
     USING carts ca
     WHERE ci.id = $1
       AND ci.cart_id = ca.id
       AND ca.user_id = $2
       AND ca.status = 'active'
     RETURNING ci.id`,
    [itemId, userId],
  );
  if (!rows[0]) throw notFound("Cart item not found.");
  await db.query(`UPDATE carts SET updated_at = now() WHERE id = $1`, [cartId]);
  const items = await loadCartItems(db, cartId);
  return {
    id: cartId,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0),
  };
}

export async function clearCart(userId: string): Promise<Cart> {
  const cartId = await getOrCreateCartId(userId);
  const db = await getDb();
  await db.query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);
  await db.query(`UPDATE carts SET updated_at = now() WHERE id = $1`, [cartId]);
  return {
    id: cartId,
    items: [],
    itemCount: 0,
    subtotalCents: 0,
  };
}
