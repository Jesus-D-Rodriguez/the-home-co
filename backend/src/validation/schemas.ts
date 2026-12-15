import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5)
  .max(254)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address.");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be 72 characters or fewer.");

const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters.")
  .max(80, "Name must be 80 characters or fewer.");

export const registerSchema = z.object({
  fullName: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(72),
});

export const productQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  category: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional(),
  sort: z
    .enum(["newest", "name", "price-asc", "price-desc", "stock"])
    .optional()
    .default("newest"),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
  inStock: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export const productParamsSchema = z.object({
  idOrSlug: z.string().trim().min(1).max(120),
});

export const addCartItemSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  quantity: z.coerce.number().int().min(1).max(99).optional().default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(99),
});

export const cartItemParamsSchema = z.object({
  itemId: z.string().uuid("Invalid cart item."),
});

export const shippingAddressSchema = z.object({
  email: emailSchema,
  fullName: nameSchema,
  line1: z.string().trim().min(3, "Enter a street address.").max(160),
  line2: z.string().trim().max(160).optional().default(""),
  city: z.string().trim().min(2, "Enter a city.").max(80),
  region: z.string().trim().max(80).optional().default(""),
  postalCode: z
    .string()
    .trim()
    .min(3, "Enter a postal code.")
    .max(16)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "Enter a valid postal code."),
  country: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase())
    .optional()
    .default("US"),
});

export const createCheckoutSchema = z.object({
  shipping: shippingAddressSchema.partial().optional(),
});

export const checkoutParamsSchema = z.object({
  orderId: z.string().trim().min(3).max(60),
});

export const cartCheckoutSchema = z.object({});

const specSchema = z.object({
  label: z.string().trim().min(1).max(40),
  value: z.string().trim().min(1).max(80),
});

const imageUrlSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .max(2048)
      .regex(
        /^(https?:\/\/|\/)[^\s<>"']+$/,
        "Use an https:// URL or a site-relative path such as /images/item.jpg.",
      ),
  ])
  .optional()
  .default("");

export const adminProductCreateSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, "SKU must be at least 3 characters.")
    .max(32)
    .regex(/^[A-Z0-9][A-Z0-9-]*$/, "Use letters, numbers, and dashes only."),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional().default(""),
  details: z.string().trim().max(4000).optional().default(""),
  categorySlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60),
  priceCents: z.coerce.number().int().min(0).max(10_000_000),
  stock: z.coerce.number().int().min(0).max(100_000),
  imageUrl: imageUrlSchema,
  specs: z.array(specSchema).max(6).optional().default([]),
  isActive: z.boolean().optional().default(true),
});

export const adminProductUpdateSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(32)
      .regex(/^[A-Z0-9][A-Z0-9-]*$/, "Use letters, numbers, and dashes only.")
      .optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(300).optional(),
    details: z.string().trim().max(4000).optional(),
    categorySlug: z.string().trim().toLowerCase().min(2).max(60).optional(),
    priceCents: z.coerce.number().int().min(0).max(10_000_000).optional(),
    stock: z.coerce.number().int().min(0).max(100_000).optional(),
    imageUrl: z
      .union([
        z.literal(""),
        z
          .string()
          .trim()
          .max(2048)
          .regex(
            /^(https?:\/\/|\/)[^\s<>"']+$/,
            "Use an https:// URL or a site-relative path such as /images/item.jpg.",
          ),
      ])
      .optional(),
    specs: z.array(specSchema).max(6).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export const adminProductsQuerySchema = productQuerySchema.extend({
  includeInactive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  lowStock: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export const orderIdParamsSchema = z.object({
  orderId: z.string().trim().min(3).max(60),
});

export const adminProductParamsSchema = z.object({
  id: z.string().uuid("Invalid product id."),
});

export const adminOrderQuerySchema = z.object({
  status: z.enum(["pending", "paid", "failed", "cancelled"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ShippingAddressInput = z.infer<typeof shippingAddressSchema>;
export type AdminProductCreateInput = z.infer<
  typeof adminProductCreateSchema
>;
export type AdminProductUpdateInput = z.infer<
  typeof adminProductUpdateSchema
>;
export type AdminOrderQueryInput = z.infer<typeof adminOrderQuerySchema>;
