import process from "node:process";

// Import this before @repo/db/db, which connects as soon as it is loaded.
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. See apps/worker/.env.example.");
  process.exit(1);
}
if (!process.env.DISCORD_WEBHOOK_URL) {
  console.warn("DISCORD_WEBHOOK_URL is not set, so no alerts will be sent.");
} else if (!URL.canParse(process.env.DISCORD_WEBHOOK_URL)) {
  console.error("DISCORD_WEBHOOK_URL is not a valid URL.");
  process.exit(1);
}
