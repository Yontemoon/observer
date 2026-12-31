import { Hono } from "hono";

const app = new Hono();

app.get("/", (c) => c.json({ name: "observer-api", status: "ok" }));

export default app;
