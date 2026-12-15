import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  addItemToCart,
  clearCart,
  getCartForUser,
  removeCartItem,
  updateCartItemQuantity,
} from "../services/cart.service.js";
import {
  addCartItemSchema,
  cartItemParamsSchema,
  updateCartItemSchema,
} from "../validation/schemas.js";

export const cartRouter = Router();

cartRouter.use(requireAuth);

cartRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const cart = await getCartForUser(req.user!.id);
    res.json({ cart });
  }),
);

cartRouter.post(
  "/items",
  validate(addCartItemSchema),
  asyncHandler(async (req, res) => {
    const { productId, quantity } = req.body as {
      productId: string;
      quantity: number;
    };
    const cart = await addItemToCart(req.user!.id, productId, quantity);
    res.status(201).json({ cart });
  }),
);

cartRouter.patch(
  "/items/:itemId",
  validate(cartItemParamsSchema, "params"),
  validate(updateCartItemSchema),
  asyncHandler(async (req, res) => {
    const { itemId } = req.params as { itemId: string };
    const { quantity } = req.body as { quantity: number };
    const cart = await updateCartItemQuantity(req.user!.id, itemId, quantity);
    res.json({ cart });
  }),
);

cartRouter.delete(
  "/items/:itemId",
  validate(cartItemParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { itemId } = req.params as { itemId: string };
    const cart = await removeCartItem(req.user!.id, itemId);
    res.json({ cart });
  }),
);

cartRouter.delete(
  "/",
  asyncHandler(async (req, res) => {
    const cart = await clearCart(req.user!.id);
    res.json({ cart });
  }),
);
