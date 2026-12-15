import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  confirmMockOrder,
  getUserOrder,
  listOrdersForUser,
  syncOrderPayment,
  updateOrderShipping,
} from "../services/order.service.js";
import {
  orderIdParamsSchema,
  shippingAddressSchema,
} from "../validation/schemas.js";

export const ordersRouter = Router();

ordersRouter.use(requireAuth);

ordersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const orders = await listOrdersForUser(req.user!.id);
    res.json({ orders });
  }),
);

ordersRouter.get(
  "/:orderId",
  validate(orderIdParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params as { orderId: string };
    const order = await getUserOrder(req.user!.id, orderId);
    res.json({ order });
  }),
);

ordersRouter.patch(
  "/:orderId/shipping",
  validate(orderIdParamsSchema, "params"),
  validate(shippingAddressSchema),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params as { orderId: string };
    const order = await updateOrderShipping(req.user!.id, orderId, req.body);
    res.json({ order });
  }),
);

ordersRouter.post(
  "/:orderId/confirm-mock",
  validate(orderIdParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params as { orderId: string };
    const order = await confirmMockOrder(req.user!.id, orderId);
    res.json({ order });
  }),
);

ordersRouter.post(
  "/:orderId/sync",
  validate(orderIdParamsSchema, "params"),
  asyncHandler(async (req, res) => {
    const { orderId } = req.params as { orderId: string };
    const order = await syncOrderPayment(req.user!.id, orderId);
    res.json({ order });
  }),
);
