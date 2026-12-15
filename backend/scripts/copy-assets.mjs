import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../src/db/schema.sql", import.meta.url));
const destinationDir = fileURLToPath(new URL("../dist/db", import.meta.url));
const destination = fileURLToPath(new URL("../dist/db/schema.sql", import.meta.url));

await mkdir(destinationDir, { recursive: true });
await copyFile(source, destination);
console.log("Copied schema.sql into dist/db.");
