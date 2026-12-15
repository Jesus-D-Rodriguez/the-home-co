import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  archiveProduct,
  createProduct,
  getAdminStats,
  listProducts,
  updateProduct,
} from "../services/product.service.js";
import {
  getOrdersForAdmin,
  getUserOrder,
} from "../services/order.service.js";
import {
  adminOrderQuerySchema,
  adminProductCreateSchema,
  adminProductParamsSchema,
  adminProductUpdateSchema,
  adminProductsQuerySchema,
  orderIdParamsSchema,
} from "../validation/schemas.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    const stats = await getAdminStats();
    res.json({ stats });
  }),
);

adminRouter.get(
  "/products",
  validate(adminProductsQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.validated as {
      search: string;
      category?: string;
      sort: "newest" | "name" | "price-asc" | "price-desc" | "stock";
      page: number;
      limit: number;
      inStock: boolean;
      includeInactive: boolean;
      lowStock: boolean;
    };
    const result = await listProducts({
      ...query,
      includeInactive: query.includeInactive,
    });
    res.json({ products: result.items, pagination: result.pagination });
  }),
);

adminRouter.post(
  "/products",
  validate(adminProductCreateSchema),
  asyncHandler(async (req, res) => {
    const product = await createProduct(req.body);
    res.status(201).json({ product });
  }),
);

adminRouter.patch(
  "/products/:id",
  validate(adminProductParamsSchema, "params"),
  validate(adminProductUpdateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const product = await updateProduct(id, req.body);
    res.json({ product });
  }),
);

adminRouter.delete(
  "/products/:id",
  validate(adminProductParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await archiveProduct(id);
    res.json({ success: true, archived: true });
  }),
);

adminRouter.get(
  "/orders",
  validate(adminOrderQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.validated as {
      status?: "pending" | "paid" | "failed" | "cancelled";
      page: number;
      limit: number;
    };
    const result = await getOrdersForAdmin(query);
    res.json({ orders: result.items, pagination: result.pagination });
  }),
);

adminRouter.get(
  "/orders/:orderId",
  validate(orderIdParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params as { orderId: string };
    const order = await getUserOrder(req.user!.id, orderId, true);
    res.json({ order });
  }),
);
