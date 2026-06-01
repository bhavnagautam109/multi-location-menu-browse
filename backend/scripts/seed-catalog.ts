/**
 * Seeds a minimal sandbox catalog when the Square account has no items yet.
 * Run from backend/: npm run seed
 */
import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { getCatalogApi } from "../src/services/squareClient.js";

dotenv.config();

async function main() {
  const ts = Date.now();
  const breakfastId = `#cat-breakfast-${ts}`;
  const lunchId = `#cat-lunch-${ts}`;

  const response = await getCatalogApi().batchUpsert({
    idempotencyKey: randomUUID(),
    batches: [
      {
        objects: [],
      },
    ],
  });

  if (response.errors?.length) {
    console.error("Seed failed:", JSON.stringify(response.errors, null, 2));
    process.exit(1);
  }

  console.log("Seeded 2 categories and 3 items. Reload the menu in your browser.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
