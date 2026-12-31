import { Hono } from "hono";
import eventRoutes from "./routes/events.js";
import health from "./routes/health.js";
import whoami from "./routes/whoami.js";

const app = new Hono();

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});
app.notFound((c) => c.json({ error: "Not found" }, 404));

app.get("/", (c) => c.json({ name: "observer-api", status: "ok" }));

app.route("/health", health);
app.route("/v1/whoami", whoami);
app.route("/v1/events", eventRoutes);

export default app;
