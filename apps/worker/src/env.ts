import process from "node:process";

// Import this before @repo/db/db, which connects as soon as it is loaded.
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. See apps/worker/.env.example.");
  process.exit(1);
}
