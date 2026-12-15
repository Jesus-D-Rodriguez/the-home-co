import { env } from "../config/env.js";
import { getDb, type Queryable } from "../db/index.js";
import {
  PRODUCT_SELECT,
  mapProduct,
  type ProductRow,
} from "../db/mappers.js";
import type { AdminStats, Pagination, Product } from "../types.js";
import { conflict, notFound } from "../utils/errors.js";
import { newId } from "../utils/crypto.js";
import type {
  AdminProductCreateInput,
  AdminProductUpdateInput,
} from "../validation/schemas.js";

export interface ProductFilters {
  search: string;
  category?: string;
  sort: "newest" | "name" | "price-asc" | "price-desc" | "stock";
  page: number;
  limit: number;
  inStock: boolean;
  includeInactive?: boolean;
  lowStock?: boolean;
}

export interface ProductListResult {
  items: Product[];
  pagination: Pagination;
}

function buildWhere(filters: ProductFilters, params: unknown[]): string {
  const clauses: string[] = [];
  if (!filters.includeInactive) {
    clauses.push("p.is_active = true");
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    clauses.push(
      `(p.name ILIKE $${params.length} OR p.description ILIKE $${params.length}
        OR p.details ILIKE $${params.length} OR p.sku ILIKE $${params.length})`,
    );
  }
  if (filters.category) {
    params.push(filters.category);
    clauses.push(`c.slug = $${params.length}`);
  }
  if (filters.inStock) {
    clauses.push("p.stock > 0");
  }
  if (filters.lowStock) {
    params.push(env.lowStockThreshold);
    clauses.push(`p.stock < $${params.length}`);
  }
  return clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
}

const SORT_SQL: Record<ProductFilters["sort"], string> = {
  newest: "p.created_at DESC, p.name ASC",
  name: "p.name ASC",
  "price-asc": "p.price_cents ASC, p.name ASC",
  "price-desc": "p.price_cents DESC, p.name ASC",
  stock: "p.stock ASC, p.name ASC",
};

export async function listProducts(
  filters: ProductFilters,
): Promise<ProductListResult> {
  const db = await getDb();
  const params: unknown[] = [];
  const where = buildWhere(filters, params);
  const offset = (filters.page - 1) * filters.limit;

  const countRows = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}`,
    params,
  );
  const total = countRows[0]?.count ?? 0;

  const rows = await db.query<ProductRow>(
    `SELECT ${PRODUCT_SELECT}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}
     ORDER BY ${SORT_SQL[filters.sort]}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, offset],
  );

  return {
    items: rows.map(mapProduct),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getProductByIdOrSlug(
  idOrSlug: string,
  includeInactive = false,
): Promise<Product> {
  const db = await getDb();
  const isUuid = UUID_PATTERN.test(idOrSlug);
  const rows = await db.query<ProductRow>(
    `SELECT ${PRODUCT_SELECT}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE ${isUuid ? "p.id = $1" : "p.slug = $1"}
       ${includeInactive ? "" : "AND p.is_active = true"}
     LIMIT 1`,
    [isUuid ? idOrSlug : idOrSlug.toLowerCase()],
  );
  const row = rows[0];
  if (!row) throw notFound("Product not found.");
  return mapProduct(row);
}

export async function getProductById(id: string): Promise<Product> {
  return getProductByIdOrSlug(id, true);
}

export async function listCategories() {
  const db = await getDb();
  const rows = await db.query<{
    id: string;
    slug: string;
    name: string;
    description: string | null;
  }>(
    `SELECT c.id, c.slug, c.name, c.description
     FROM categories c
     ORDER BY c.sort_order ASC, c.name ASC`,
  );
  return rows;
}

function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "product";
}

async function uniqueSlug(
  tx: Queryable,
  base: string,
  ignoreProductId?: string,
): Promise<string> {
  let attempt = base;
  let suffix = 2;
  while (true) {
    const rows = await tx.query<{ id: string }>(
      `SELECT id FROM products WHERE slug = $1 ${ignoreProductId ? "AND id <> $2" : ""} LIMIT 1`,
      ignoreProductId ? [attempt, ignoreProductId] : [attempt],
    );
    if (rows.length === 0) return attempt;
    attempt = `${base}-${suffix++}`.slice(0, 90);
  }
}

async function resolveCategoryId(
  tx: Queryable,
  categorySlug: string,
): Promise<string> {
  const rows = await tx.query<{ id: string }>(
    `SELECT id FROM categories WHERE slug = $1 LIMIT 1`,
    [categorySlug],
  );
  const row = rows[0];
  if (!row) throw notFound("Category not found.");
  return row.id;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "23505"
  );
}

export async function createProduct(
  input: AdminProductCreateInput,
): Promise<Product> {
  const db = await getDb();

  try {
    const productId = await db.transaction(async (tx) => {
      const categoryId = await resolveCategoryId(tx, input.categorySlug);
      const slug = await uniqueSlug(tx, slugify(input.name));
      const id = newId();
      await tx.query(
        `INSERT INTO products
          (id, sku, slug, name, description, details, price_cents, stock,
           category_id, image_url, specs, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)`,
        [
          id,
          input.sku,
          slug,
          input.name,
          input.description,
          input.details,
          input.priceCents,
          input.stock,
          categoryId,
          input.imageUrl || null,
          JSON.stringify(input.specs ?? []),
          input.isActive,
        ],
      );
      return id;
    });
    return getProductById(productId);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict("A product with this SKU or slug already exists.", {
        sku: "SKU must be unique.",
      });
    }
    throw error;
  }
}

export async function updateProduct(
  id: string,
  input: AdminProductUpdateInput,
): Promise<Product> {
  const db = await getDb();

  try {
    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM products WHERE id = $1 LIMIT 1`,
        [id],
      );
      if (!existing[0]) throw notFound("Product not found.");

      const sets: string[] = [];
      const params: unknown[] = [];

      if (input.sku !== undefined) {
        params.push(input.sku);
        sets.push(`sku = $${params.length}`);
      }
      if (input.name !== undefined) {
        params.push(input.name);
        sets.push(`name = $${params.length}`);
      }
      if (input.description !== undefined) {
        params.push(input.description);
        sets.push(`description = $${params.length}`);
      }
      if (input.details !== undefined) {
        params.push(input.details);
        sets.push(`details = $${params.length}`);
      }
      if (input.priceCents !== undefined) {
        params.push(input.priceCents);
        sets.push(`price_cents = $${params.length}`);
      }
      if (input.stock !== undefined) {
        params.push(input.stock);
        sets.push(`stock = $${params.length}`);
      }
      if (input.categorySlug !== undefined) {
        const categoryId = await resolveCategoryId(tx, input.categorySlug);
        params.push(categoryId);
        sets.push(`category_id = $${params.length}`);
      }
      if (input.imageUrl !== undefined) {
        params.push(input.imageUrl || null);
        sets.push(`image_url = $${params.length}`);
      }
      if (input.specs !== undefined) {
        params.push(JSON.stringify(input.specs));
        sets.push(`specs = $${params.length}::jsonb`);
      }
      if (input.isActive !== undefined) {
        params.push(input.isActive);
        sets.push(`is_active = $${params.length}`);
      }

      if (sets.length === 0) return;

      params.push(id);
      await tx.query(
        `UPDATE products SET ${sets.join(", ")}, updated_at = now()
         WHERE id = $${params.length}`,
        params,
      );
    });
    return getProductById(id);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict("A product with this SKU already exists.", {
        sku: "SKU must be unique.",
      });
    }
    throw error;
  }
}

export async function archiveProduct(id: string): Promise<void> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `UPDATE products SET is_active = false, updated_at = now()
     WHERE id = $1 AND is_active = true RETURNING id`,
    [id],
  );
  if (!rows[0]) {
    const existing = await db.query<{ id: string }>(
      `SELECT id FROM products WHERE id = $1`,
      [id],
    );
    if (!existing[0]) throw notFound("Product not found.");
  }
}

export async function getAdminStats(): Promise<AdminStats> {
  const db = await getDb();
  const productRows = await db.query<{
    total_skus: number;
    total_units: number;
    low_stock: number;
  }>(
    `SELECT
       count(*)::int AS total_skus,
       coalesce(sum(stock), 0)::int AS total_units,
       count(*) FILTER (WHERE stock < $1)::int AS low_stock
     FROM products WHERE is_active = true`,
    [env.lowStockThreshold],
  );
  const orderRows = await db.query<{
    orders_paid: number;
    revenue_cents: number;
    pending_orders: number;
  }>(
    `SELECT
       count(*) FILTER (WHERE status = 'paid')::int AS orders_paid,
       coalesce(sum(total_cents) FILTER (WHERE status = 'paid'), 0)::int AS revenue_cents,
       count(*) FILTER (WHERE status = 'pending')::int AS pending_orders
     FROM orders`,
  );
  const products = productRows[0];
  const orders = orderRows[0];
  return {
    totalSkus: products?.total_skus ?? 0,
    totalUnits: products?.total_units ?? 0,
    lowStockCount: products?.low_stock ?? 0,
    lowStockThreshold: env.lowStockThreshold,
    ordersPaid: orders?.orders_paid ?? 0,
    revenueCents: orders?.revenue_cents ?? 0,
    pendingOrders: orders?.pending_orders ?? 0,
  };
}
