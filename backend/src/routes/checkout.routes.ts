import { Router } from "express";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/async-handler.js";
import { createCheckout } from "../services/order.service.js";
import { createCheckoutSchema } from "../validation/schemas.js";

export const checkoutRouter = Router();

checkoutRouter.get("/config", (_req, res) => {
  res.json({
    mode: env.stripeMode,
    publishableKey: env.stripeMode === "stripe" ? env.stripePublishableKey : null,
    currency: env.currency,
    taxRate: env.taxRate,
    freeShippingThresholdCents: env.freeShippingThresholdCents,
    shippingFlatCents: env.shippingFlatCents,
  });
});

checkoutRouter.post(
  "/",
  requireAuth,
  validate(createCheckoutSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      shipping?: Record<string, string | undefined>;
    };
    const session = await createCheckout(req.user!.id, {
      shipping: body.shipping,
    });
    res.status(201).json(session);
  }),
);
