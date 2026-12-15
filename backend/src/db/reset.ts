import { rm } from "node:fs/promises";
import { env } from "../config/env.js";
import { closeDb, getDb, loadSchemaSql } from "./index.js";
import { seedDatabase } from "./seed-data.js";

async function main() {
  if (env.databaseUrl) {
    const db = await getDb();
    console.log("Dropping and rebuilding all tables in PostgreSQL.");
    await db.exec(`
      DROP TABLE IF EXISTS stripe_events, payments, order_items, orders,
        cart_items, carts, products, categories, refresh_tokens, users CASCADE;
      DROP SEQUENCE IF EXISTS order_number_seq;
    `);
  } else {
    await closeDb();
    if (env.pgliteDataDir !== "memory://") {
      await rm(env.pgliteDataDir, { recursive: true, force: true });
      console.log(`Removed local database directory ${env.pgliteDataDir}.`);
    }
  }

  const db = await getDb();
  await db.exec(await loadSchemaSql());
  const result = await seedDatabase({ log: true });
  console.log(
    `Reset complete — categories: ${result.categories}, products: ${result.products}, users: ${result.users}.`,
  );
  await closeDb();
}

main().catch(async (error) => {
  console.error("Reset failed:", error);
  await closeDb().catch(() => undefined);
  process.exit(1);
});
