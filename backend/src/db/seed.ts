import { closeDb, getDb, migrate } from "./index.js";
import { seedDatabase } from "./seed-data.js";

async function main() {
  const db = await getDb();
  console.log(`Using ${db.kind} database.`);
  await migrate();
  const result = await seedDatabase({ log: true });
  console.log(
    `Seed summary — categories: ${result.categories}, products: ${result.products}, users: ${result.users}.`,
  );
  await closeDb();
}

main().catch(async (error) => {
  console.error("Seed failed:", error);
  await closeDb().catch(() => undefined);
  process.exit(1);
});
