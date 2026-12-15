import { Router } from "express";
import { env } from "../config/env.js";
import { getDb } from "../db/index.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/errors.js";
import {
  cancelOrderPayment,
  failOrderPayment,
  finalizeOrderByPaymentIntent,
} from "../services/order.service.js";
import { constructWebhookEvent } from "../services/stripe.service.js";

export const stripeWebhookRouter = Router();

stripeWebhookRouter.post(
  "/webhook",
  asyncHandler(async (req, res) => {
    if (env.stripeMode !== "stripe") {
      throw new ApiError(
        503,
        "PAYMENT_ERROR",
        "Stripe webhooks are disabled in mock payment mode.",
      );
    }
    const signature = req.headers["stripe-signature"];
    if (typeof signature !== "string" || !signature) {
      throw new ApiError(400, "VALIDATION_ERROR", "Missing Stripe signature.");
    }
    if (!Buffer.isBuffer(req.body)) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid webhook payload.");
    }

    let event;
    try {
      event = constructWebhookEvent(req.body, signature);
    } catch {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Stripe webhook signature verification failed.",
      );
    }

    const db = await getDb();
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO stripe_events (id, type) VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING id`,
      [event.id, event.type],
    );
    if (!inserted[0]) {
      res.json({ received: true, duplicate: true });
      return;
    }

    try {
      const object = event.data.object as {
        id?: string;
        status?: string;
        last_payment_error?: { message?: string };
      };
      const intentId = object.id;
      if (intentId) {
        if (event.type === "payment_intent.succeeded") {
          await finalizeOrderByPaymentIntent(intentId, "succeeded");
        } else if (event.type === "payment_intent.payment_failed") {
          await failOrderPayment(
            intentId,
            object.last_payment_error?.message ?? "Payment failed.",
          );
        } else if (event.type === "payment_intent.canceled") {
          await cancelOrderPayment(intentId);
        }
      }
    } catch (error) {
      await db.query(`DELETE FROM stripe_events WHERE id = $1`, [event.id]);
      throw error;
    }

    res.json({ received: true });
  }),
);
