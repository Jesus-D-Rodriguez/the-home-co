import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closeDb, getDb, migrate } from "./db/index.js";
import { seedDatabase } from "./db/seed-data.js";
import { releaseExpiredOrders } from "./services/order.service.js";
import { cleanupExpiredTokens } from "./services/auth.service.js";

async function bootstrap() {
  const db = await getDb();
  await migrate();

  if (env.autoSeed) {
    const result = await seedDatabase();
    if (result.products > 0 || result.users > 0) {
      console.log(
        `Seeded ${result.products} products and ${result.users} accounts (${db.kind}).`,
      );
    }
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      [
        "",
        "  The Home Co. API",
        `  http://localhost:${env.port}`,
        `  database   ${db.kind}`,
        `  payments   ${env.stripeMode === "stripe" ? "Stripe" : "mock (local)"}`,
        "",
      ].join("\n"),
    );
  });

  const sweep = setInterval(() => {
    releaseExpiredOrders()
      .then((released) => {
        if (released > 0) {
          console.log(`Released stock for ${released} expired checkout(s).`);
        }
      })
      .catch((error) => console.error("Order expiry sweep failed:", error));
    cleanupExpiredTokens().catch((error) =>
      console.error("Token cleanup failed:", error),
    );
  }, 60_000);
  sweep.unref();

  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received — shutting down.`);
    clearInterval(sweep);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 8_000).unref();
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((error) => {
  console.error("Failed to start The Home Co. API:", error);
  process.exit(1);
});
