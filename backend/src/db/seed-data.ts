import { env } from "../config/env.js";
import { getDb } from "./index.js";
import { hashPassword, newId } from "../utils/crypto.js";

const CATEGORIES = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "kitchen",
    name: "Kitchen",
    description: "Cookware, boards, and tools for the heart of the home.",
    sortOrder: 1,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "bath-linen",
    name: "Bath & Linen",
    description: "Soft, organic linens and everyday bath rituals.",
    sortOrder: 2,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    slug: "storage",
    name: "Storage",
    description: "Woven baskets and quiet ways to keep things tidy.",
    sortOrder: 3,
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    slug: "lighting",
    name: "Lighting",
    description: "Warm, low-glare lighting for slow evenings.",
    sortOrder: 4,
  },
];

const PRODUCTS = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    sku: "SKU-K01",
    slug: "dutch-oven-5qt",
    name: "Cast Iron Dutch Oven 5QT",
    description: "Enameled cast iron, oven-safe to 500°F",
    details:
      "Heavy-gauge enameled cast iron built for slow braising, sourdough baking, and everyday stovetop simmering. Compatible with induction, gas, and electric ranges. The cream enamel interior resists staining and releases food cleanly; the tight-fitting lid locks in moisture.",
    priceCents: 12800,
    stock: 12,
    categoryId: CATEGORIES[0].id,
    imageUrl: "/images/dutch-oven.jpg",
    specs: [
      { label: "Capacity", value: "5 Quarts (4.7L)" },
      { label: "Material", value: "Enameled Cast Iron" },
      { label: "Heat rating", value: "Oven safe 500°F" },
    ],
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    sku: "SKU-B04",
    slug: "organic-waffle-bath-towel-set",
    name: "Organic Waffle Bath Towel Set",
    description: "100% GOTS organic cotton, 2 bath + 2 hand",
    details:
      "A four-piece waffle-weave set that dries fast and softens with every wash. Woven from long-staple GOTS-certified organic cotton in a quiet, nubby texture that brings a little spa calm to the everyday.",
    priceCents: 4800,
    stock: 19,
    categoryId: CATEGORIES[1].id,
    imageUrl: "/images/waffle-towels.jpg",
    specs: [
      { label: "Material", value: "100% GOTS organic cotton" },
      { label: "Set includes", value: "2 bath + 2 hand towels" },
      { label: "Weight", value: "600 gsm" },
    ],
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    sku: "SKU-S12",
    slug: "woven-seagrass-storage-basket",
    name: "Woven Seagrass Storage Basket",
    description: "Hand-braided natural seagrass, 38cm tall",
    details:
      "Hand-braided from natural seagrass with generous handles and a softly slouched silhouette. Sized for throws, toys, or a week of laundry, it brings texture and warmth to shelves and quiet corners.",
    priceCents: 3600,
    stock: 3,
    categoryId: CATEGORIES[2].id,
    imageUrl: "/images/storage-basket.jpg",
    specs: [
      { label: "Material", value: "Natural seagrass" },
      { label: "Height", value: "38 cm" },
      { label: "Care", value: "Spot clean, keep dry" },
    ],
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    sku: "SKU-K08",
    slug: "acacia-wood-cutting-board",
    name: "Acacia Wood Cutting Board",
    description: "End-grain solid acacia, juice groove",
    details:
      "A sturdy end-grain board cut from solid acacia, finished with food-safe oil. A perimeter juice groove keeps counters tidy, while the deep grain makes it as good-looking on the table as it is useful at the stove.",
    priceCents: 4200,
    stock: 15,
    categoryId: CATEGORIES[0].id,
    imageUrl: "/images/cutting-board.jpg",
    specs: [
      { label: "Material", value: "Solid acacia wood" },
      { label: "Size", value: "45 × 30 cm" },
      { label: "Care", value: "Hand wash, oil monthly" },
    ],
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    sku: "SKU-L09",
    slug: "brushed-brass-table-lamp",
    name: "Brushed Brass Table Lamp",
    description: "Warm linen shade, rotary brass dimmer",
    details:
      "A slender brushed-brass base with a hand-finished linen shade and a smooth rotary dimmer. Designed for low, warm light on bedside tables and reading chairs—never harsh, always easy on the eyes.",
    priceCents: 8400,
    stock: 7,
    categoryId: CATEGORIES[3].id,
    imageUrl: "/images/table-lamp.jpg",
    specs: [
      { label: "Material", value: "Brushed brass" },
      { label: "Bulb", value: "E26 · 60W max (LED ready)" },
      { label: "Shade", value: "Natural linen" },
    ],
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    sku: "SKU-B03",
    slug: "amber-glass-soap-dispenser-set",
    name: "Amber Glass Soap Dispenser Set",
    description: "Refillable 500ml glass bottles, matte pumps",
    details:
      "Two refillable amber-glass bottles with matte pumps, made to sit beautifully beside the sink. UV-tinted glass is kind to light-sensitive formulas, and the wide mouth makes refilling clean and easy.",
    priceCents: 2800,
    stock: 4,
    categoryId: CATEGORIES[1].id,
    imageUrl: "/images/soap-dispenser.jpg",
    specs: [
      { label: "Volume", value: "2 × 500 ml" },
      { label: "Finish", value: "Amber glass, matte pump" },
      { label: "Refillable", value: "Yes" },
    ],
  },
];

async function ensureUser(input: {
  id: string;
  email: string;
  password: string;
  fullName: string;
  role: "customer" | "admin";
}): Promise<boolean> {
  const db = await getDb();
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1`,
    [input.email],
  );
  if (existing[0]) return false;
  const hash = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO users (id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.id, input.email, hash, input.fullName, input.role],
    );
    await tx.query(
      `INSERT INTO carts (id, user_id, status) VALUES ($1, $2, 'active')
       ON CONFLICT DO NOTHING`,
      [newId(), input.id],
    );
  });
  return true;
}

export async function seedDatabase(options: { log?: boolean } = {}): Promise<{
  categories: number;
  products: number;
  users: number;
}> {
  const db = await getDb();
  let categories = 0;
  let products = 0;
  let users = 0;

  for (const category of CATEGORIES) {
    const rows = await db.query<{ id: string }>(
      `INSERT INTO categories (id, slug, name, description, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO NOTHING
       RETURNING id`,
      [
        category.id,
        category.slug,
        category.name,
        category.description,
        category.sortOrder,
      ],
    );
    if (rows[0]) categories += 1;
  }

  for (const product of PRODUCTS) {
    const rows = await db.query<{ id: string }>(
      `INSERT INTO products
        (id, sku, slug, name, description, details, price_cents, stock,
         category_id, image_url, specs, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, true)
       ON CONFLICT (sku) DO NOTHING
       RETURNING id`,
      [
        product.id,
        product.sku,
        product.slug,
        product.name,
        product.description,
        product.details,
        product.priceCents,
        product.stock,
        product.categoryId,
        product.imageUrl,
        JSON.stringify(product.specs),
      ],
    );
    if (rows[0]) products += 1;
  }

  const adminCreated = await ensureUser({
    id: "90000000-0000-4000-8000-000000000001",
    email: env.adminEmail,
    password: env.adminPassword,
    fullName: env.adminName,
    role: "admin",
  });
  if (adminCreated) users += 1;

  const customerCreated = await ensureUser({
    id: "90000000-0000-4000-8000-000000000002",
    email: env.demoCustomerEmail,
    password: env.demoCustomerPassword,
    fullName: env.demoCustomerName,
    role: "customer",
  });
  if (customerCreated) users += 1;

  if (options.log) {
    console.log(
      `Seed complete — ${categories} categories, ${products} products, ${users} users added.`,
    );
  }
  return { categories, products, users };
}
