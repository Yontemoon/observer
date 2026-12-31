import "./env.js";
import process from "node:process";
import { serve } from "@hono/node-server";
import { db } from "@repo/db/db";
import app from "./app.js";

// Without a listener, losing an idle connection (such as when the database
// restarts) would crash the process. The pool reconnects by itself.
db.$client.on("error", (error) => {
  console.error("Lost a database connection:", error.message);
});

const port = Number(process.env.PORT ?? 3001);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
