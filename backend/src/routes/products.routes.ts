import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { validate } from "../middleware/validate.js";
import {
  getProductByIdOrSlug,
  listCategories,
  listProducts,
} from "../services/product.service.js";
import {
  productParamsSchema,
  productQuerySchema,
} from "../validation/schemas.js";

export const productsRouter = Router();

productsRouter.get(
  "/",
  validate(productQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.validated as {
      search: string;
      category?: string;
      sort: "newest" | "name" | "price-asc" | "price-desc" | "stock";
      page: number;
      limit: number;
      inStock: boolean;
    };
    const result = await listProducts({ ...query, includeInactive: false });
    res.json({ products: result.items, pagination: result.pagination });
  }),
);

productsRouter.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const categories = await listCategories();
    res.json({ categories });
  }),
);

productsRouter.get(
  "/:idOrSlug",
  validate(productParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { idOrSlug } = req.params as { idOrSlug: string };
    const product = await getProductByIdOrSlug(idOrSlug);
    res.json({ product });
  }),
);
