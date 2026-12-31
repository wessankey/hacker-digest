import { defineConfig } from "drizzle-kit";

// Only used to generate migrations, which needs no database.
// scripts/migrate.ts applies them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/api/services/storage/schema.ts",
  out: "./drizzle",
});
