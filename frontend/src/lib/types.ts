export type UserRole = "customer" | "admin";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  details: string;
  priceCents: number;
  stock: number;
  category: Category;
  imageUrl: string | null;
  specs: ProductSpec[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartProduct {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  imageUrl: string | null;
  category: Category;
}

export interface CartItem {
  id: string;
  quantity: number;
  lineTotalCents: number;
  product: CartProduct;
}

export interface Cart {
  id: string;
  items: CartItem[];
  itemCount: number;
  subtotalCents: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ShippingAddress {
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode: string;
  country: string;
}

export type OrderStatus = "pending" | "paid" | "failed" | "cancelled";
export type PaymentStatus =
  | "requires_payment"
  | "processing"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "refunded";

export interface OrderItem {
  id: string;
  productId: string | null;
  productName: string;
  productSlug?: string | null;
  sku: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  email: string;
  fullName: string;
  shippingAddress: ShippingAddress | null;
  payment: {
    provider: string;
    status: PaymentStatus;
    stripePaymentIntentId: string | null;
    error: string | null;
  };
  items: OrderItem[];
  itemCount: number;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
}

export interface CheckoutSession {
  order: Order;
  payment: {
    mode: "stripe" | "mock";
    clientSecret: string | null;
    publishableKey: string | null;
    paymentIntentId: string | null;
  };
}

export interface CheckoutConfig {
  mode: "stripe" | "mock";
  publishableKey: string | null;
  currency: string;
  taxRate: number;
  freeShippingThresholdCents: number;
  shippingFlatCents: number;
}

export interface AdminStats {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  lowStockThreshold: number;
  ordersPaid: number;
  revenueCents: number;
  pendingOrders: number;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
    requestId?: string;
  };
}
