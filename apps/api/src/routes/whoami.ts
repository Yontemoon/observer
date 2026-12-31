import { Hono } from "hono";
import { requireIngestKey } from "../auth.js";

const whoami = new Hono();

whoami.get("/", requireIngestKey, (c) => {
  const { project, service } = c.get("caller");
  return c.json({ project, service });
});

export default whoami;
