import type {
  AdminStats,
  ApiErrorBody,
  Cart,
  Category,
  CheckoutConfig,
  CheckoutSession,
  Order,
  Pagination,
  Product,
  User,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  accessTokenExpiresIn: string;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipRefresh?: boolean;
}

let refreshPromise: Promise<AuthResponse | null> | null = null;

async function rawRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const body = (data ?? {}) as ApiErrorBody;
    throw new ApiError(
      response.status,
      body.error?.code ?? "REQUEST_FAILED",
      body.error?.message ?? "Something went wrong. Please try again.",
      body.error?.details,
    );
  }

  return data as T;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = rawRequest<AuthResponse>("/api/auth/refresh", {
      method: "POST",
      skipRefresh: true,
    })
      .then((result) => {
        setAccessToken(result.accessToken);
        return result;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, options);
  } catch (error) {
    const shouldRefresh =
      error instanceof ApiError &&
      error.status === 401 &&
      !options.skipRefresh &&
      !path.startsWith("/api/auth/login") &&
      !path.startsWith("/api/auth/register") &&
      !path.startsWith("/api/auth/refresh");

    if (!shouldRefresh) throw error;

    const session = await refreshSession();
    if (!session) throw error;
    return rawRequest<T>(path, { ...options, skipRefresh: true });
  }
}

function toQuery(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

/* ------------------------------- Auth ---------------------------------- */

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const result = await request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      skipRefresh: true,
    });
    setAccessToken(result.accessToken);
    return result;
  },
  async register(fullName: string, email: string, password: string): Promise<AuthResponse> {
    const result = await request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: { fullName, email, password },
      skipRefresh: true,
    });
    setAccessToken(result.accessToken);
    return result;
  },
  async logout(): Promise<void> {
    try {
      await rawRequest("/api/auth/logout", { method: "POST", skipRefresh: true });
    } finally {
      setAccessToken(null);
    }
  },
  async me(): Promise<User> {
    const result = await request<{ user: User }>("/api/auth/me");
    return result.user;
  },
};

/* ------------------------------ Catalog -------------------------------- */

export interface ProductQuery {
  search?: string;
  category?: string;
  sort?: "newest" | "name" | "price-asc" | "price-desc" | "stock";
  page?: number;
  limit?: number;
  inStock?: boolean;
}

export const catalogApi = {
  async products(params: ProductQuery = {}): Promise<{
    products: Product[];
    pagination: Pagination;
  }> {
    return request(`/api/products${toQuery(params as Record<string, string | number | boolean | undefined>)}`);
  },
  async product(idOrSlug: string): Promise<Product> {
    const result = await request<{ product: Product }>(
      `/api/products/${encodeURIComponent(idOrSlug)}`,
    );
    return result.product;
  },
  async categories(): Promise<Category[]> {
    const result = await request<{ categories: Category[] }>("/api/products/categories");
    return result.categories;
  },
};

/* -------------------------------- Cart --------------------------------- */

export const cartApi = {
  async get(): Promise<Cart> {
    const result = await request<{ cart: Cart }>("/api/cart");
    return result.cart;
  },
  async add(productId: string, quantity = 1): Promise<Cart> {
    const result = await request<{ cart: Cart }>("/api/cart/items", {
      method: "POST",
      body: { productId, quantity },
    });
    return result.cart;
  },
  async updateQuantity(itemId: string, quantity: number): Promise<Cart> {
    const result = await request<{ cart: Cart }>(`/api/cart/items/${itemId}`, {
      method: "PATCH",
      body: { quantity },
    });
    return result.cart;
  },
  async remove(itemId: string): Promise<Cart> {
    const result = await request<{ cart: Cart }>(`/api/cart/items/${itemId}`, {
      method: "DELETE",
    });
    return result.cart;
  },
  async clear(): Promise<Cart> {
    const result = await request<{ cart: Cart }>("/api/cart", { method: "DELETE" });
    return result.cart;
  },
};

/* ------------------------------ Checkout ------------------------------- */

export interface CheckoutInput {
  shipping?: {
    email?: string;
    fullName?: string;
    line1?: string;
    line2?: string;
    city?: string;
    region?: string;
    postalCode?: string;
    country?: string;
  };
}

export const checkoutApi = {
  async config(): Promise<CheckoutConfig> {
    return request<CheckoutConfig>("/api/checkout/config");
  },
  async create(input: CheckoutInput): Promise<CheckoutSession> {
    return request<CheckoutSession>("/api/checkout", {
      method: "POST",
      body: input,
    });
  },
};

/* ------------------------------- Orders -------------------------------- */

export const ordersApi = {
  async list(): Promise<Order[]> {
    const result = await request<{ orders: Order[] }>("/api/orders");
    return result.orders;
  },
  async get(idOrNumber: string): Promise<Order> {
    const result = await request<{ order: Order }>(
      `/api/orders/${encodeURIComponent(idOrNumber)}`,
    );
    return result.order;
  },
  async updateShipping(
    idOrNumber: string,
    shipping: NonNullable<CheckoutInput["shipping"]>,
  ): Promise<Order> {
    const result = await request<{ order: Order }>(
      `/api/orders/${encodeURIComponent(idOrNumber)}/shipping`,
      { method: "PATCH", body: shipping },
    );
    return result.order;
  },
  async confirmMock(idOrNumber: string): Promise<Order> {
    const result = await request<{ order: Order }>(
      `/api/orders/${encodeURIComponent(idOrNumber)}/confirm-mock`,
      { method: "POST" },
    );
    return result.order;
  },
  async sync(idOrNumber: string): Promise<Order> {
    const result = await request<{ order: Order }>(
      `/api/orders/${encodeURIComponent(idOrNumber)}/sync`,
      { method: "POST" },
    );
    return result.order;
  },
};

/* -------------------------------- Admin -------------------------------- */

export interface AdminProductInput {
  sku?: string;
  name?: string;
  description?: string;
  details?: string;
  categorySlug?: string;
  priceCents?: number;
  stock?: number;
  imageUrl?: string;
  isActive?: boolean;
}

export const adminApi = {
  async stats(): Promise<AdminStats> {
    const result = await request<{ stats: AdminStats }>("/api/admin/stats");
    return result.stats;
  },
  async products(params: ProductQuery & { includeInactive?: boolean; lowStock?: boolean }) {
    return request<{ products: Product[]; pagination: Pagination }>(
      `/api/admin/products${toQuery(params as Record<string, string | number | boolean | undefined>)}`,
    );
  },
  async create(input: AdminProductInput): Promise<Product> {
    const result = await request<{ product: Product }>("/api/admin/products", {
      method: "POST",
      body: input,
    });
    return result.product;
  },
  async update(id: string, input: AdminProductInput): Promise<Product> {
    const result = await request<{ product: Product }>(`/api/admin/products/${id}`, {
      method: "PATCH",
      body: input,
    });
    return result.product;
  },
  async archive(id: string): Promise<void> {
    await request(`/api/admin/products/${id}`, { method: "DELETE" });
  },
  async orders(params: { status?: string; page?: number; limit?: number } = {}) {
    return request<{ orders: Order[]; pagination: Pagination }>(
      `/api/admin/orders${toQuery(params as Record<string, string | number | boolean | undefined>)}`,
    );
  },
};
