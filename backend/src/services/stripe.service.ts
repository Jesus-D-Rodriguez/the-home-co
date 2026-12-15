import Stripe from "stripe";
import { env } from "../config/env.js";

let client: Stripe | null = null;

function getStripe(): Stripe {
  if (env.stripeMode !== "stripe") {
    throw new Error("Stripe is not configured.");
  }
  if (!client) {
    client = new Stripe(env.stripeSecretKey);
  }
  return client;
}

export interface PaymentIntentResult {
  id: string;
  clientSecret: string | null;
  status: string;
}

export async function createPaymentIntent(params: {
  orderId: string;
  orderNumber: string;
  userId: string;
  amountCents: number;
  currency: string;
  email: string;
}): Promise<PaymentIntentResult> {
  const stripe = getStripe();
  const intent = await stripe.paymentIntents.create(
    {
      amount: params.amountCents,
      currency: params.currency,
      automatic_payment_methods: { enabled: true },
      receipt_email: params.email,
      description: `The Home Co. order ${params.orderNumber}`,
      metadata: {
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        userId: params.userId,
      },
    },
    { idempotencyKey: `the-home-co-order-${params.orderId}` },
  );
  return {
    id: intent.id,
    clientSecret: intent.client_secret,
    status: intent.status,
  };
}

export async function retrievePaymentIntent(
  id: string,
): Promise<PaymentIntentResult> {
  const stripe = getStripe();
  const intent = await stripe.paymentIntents.retrieve(id);
  return {
    id: intent.id,
    clientSecret: intent.client_secret,
    status: intent.status,
  };
}

export async function cancelPaymentIntent(id: string): Promise<void> {
  try {
    const stripe = getStripe();
    await stripe.paymentIntents.cancel(id);
  } catch {
    // Already succeeded, cancelled, or not cancelable — safe to ignore.
  }
}

export async function updatePaymentIntentEmail(
  id: string,
  email: string,
): Promise<void> {
  try {
    const stripe = getStripe();
    await stripe.paymentIntents.update(id, { receipt_email: email });
  } catch {
    // Receipt email is a convenience; never block checkout on it.
  }
}

export function constructWebhookEvent(
  payload: Buffer,
  signature: string,
): Stripe.Event {
  if (!env.stripeWebhookSecret) {
    throw new Error("STRIPE_WEBHOOK_SECRET is not configured.");
  }
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(
    payload,
    signature,
    env.stripeWebhookSecret,
  );
}
