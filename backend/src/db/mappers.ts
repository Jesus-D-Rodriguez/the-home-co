import type {
  Category,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductSpec,
  ShippingAddress,
} from "../types.js";

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

export interface ProductRow {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  details: string;
  price_cents: number;
  stock: number;
  category_id: string;
  image_url: string | null;
  specs: unknown;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
  category_slug: string;
  category_name: string;
  category_description: string | null;
}

export interface OrderRow {
  id: string;
  order_number: string;
  user_id: string;
  status: OrderStatus;
  subtotal_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  currency: string;
  email: string;
  full_name: string;
  shipping_address: unknown;
  payment_provider: string;
  stripe_payment_intent_id: string | null;
  payment_error: string | null;
  stock_reserved: boolean;
  expires_at: Date | string | null;
  created_at: Date | string;
  paid_at: Date | string | null;
  payment_status: PaymentStatus | null;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_slug: string | null;
  sku: string;
  image_url: string | null;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
}

const iso = (value: Date | string | null): string | null => {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
};

export function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
  };
}

function normalizeSpecs(value: unknown): ProductSpec[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is ProductSpec =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as ProductSpec).label === "string" &&
        typeof (entry as ProductSpec).value === "string",
    )
    .map((entry) => ({ label: entry.label, value: entry.value }));
}

export function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    slug: row.slug,
    name: row.name,
    description: row.description,
    details: row.details,
    priceCents: row.price_cents,
    stock: row.stock,
    category: {
      id: row.category_id,
      slug: row.category_slug,
      name: row.category_name,
      description: row.category_description,
    },
    imageUrl: row.image_url,
    specs: normalizeSpecs(row.specs),
    isActive: row.is_active,
    createdAt: iso(row.created_at) ?? "",
    updatedAt: iso(row.updated_at) ?? "",
  };
}

function normalizeShipping(value: unknown): ShippingAddress | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<ShippingAddress>;
  if (
    typeof candidate.line1 !== "string" ||
    typeof candidate.city !== "string" ||
    typeof candidate.postalCode !== "string" ||
    typeof candidate.country !== "string"
  ) {
    return null;
  }
  return {
    line1: candidate.line1,
    line2: candidate.line2,
    city: candidate.city,
    region: candidate.region,
    postalCode: candidate.postalCode,
    country: candidate.country,
  };
}

export function mapOrderItem(row: OrderItemRow): OrderItem {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    productSlug: row.product_slug,
    sku: row.sku,
    imageUrl: row.image_url,
    unitPriceCents: row.unit_price_cents,
    quantity: row.quantity,
    lineTotalCents: row.line_total_cents,
  };
}

export function mapOrder(row: OrderRow, items: OrderItemRow[]): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    currency: row.currency,
    email: row.email,
    fullName: row.full_name,
    shippingAddress: normalizeShipping(row.shipping_address),
    payment: {
      provider: row.payment_provider,
      status: row.payment_status ?? "requires_payment",
      stripePaymentIntentId: row.stripe_payment_intent_id,
      error: row.payment_error,
    },
    items: items.map(mapOrderItem),
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    createdAt: iso(row.created_at) ?? "",
    paidAt: iso(row.paid_at),
    expiresAt: iso(row.expires_at),
  };
}

export const PRODUCT_SELECT = `
  p.id, p.sku, p.slug, p.name, p.description, p.details, p.price_cents, p.stock,
  p.category_id, p.image_url, p.specs, p.is_active, p.created_at, p.updated_at,
  c.slug AS category_slug, c.name AS category_name,
  c.description AS category_description
`;

export const ORDER_SELECT = `
  o.*,
  (SELECT pay.status FROM payments pay WHERE pay.order_id = o.id ORDER BY pay.created_at DESC LIMIT 1) AS payment_status
`;

export const ORDER_ITEM_SELECT = `
  oi.id, oi.order_id, oi.product_id, oi.product_name, oi.sku, oi.image_url,
  oi.unit_price_cents, oi.quantity, oi.line_total_cents,
  p.slug AS product_slug
`;
