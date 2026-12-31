import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "@repo/db/db";
import { HEALTH_TIMEOUT_MS } from "../constants.js";

const health = new Hono();

health.get("/", async (c) => {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Database timed out")),
          HEALTH_TIMEOUT_MS,
        );
      }),
    ]);
    return c.json({ status: "ok", database: "ok" });
  } catch (error) {
    console.error("Health check failed:", error);
    return c.json({ status: "error", database: "unreachable" }, 503);
  } finally {
    clearTimeout(timer);
  }
});

export default health;
