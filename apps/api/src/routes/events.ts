import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { db } from "@repo/db/db";
import { events } from "@repo/db/schema";
import { requireIngestKey } from "../auth.js";
import { MAX_BODY_BYTES, MAX_EVENTS } from "../constants.js";
import { batchSchema } from "../events.js";

const eventRoutes = new Hono();

eventRoutes.post(
  "/",
  requireIngestKey,
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: (c) =>
      c.json({ error: `Body is over ${MAX_BODY_BYTES} bytes` }, 413),
  }),
  async (c) => {
    let body: unknown;
    try {
      body = JSON.parse(await c.req.text());
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return c.json({ error: "Body is not valid JSON" }, 400);
    }
    if (Array.isArray(body) && body.length > MAX_EVENTS) {
      return c.json(
        { error: `Send at most ${MAX_EVENTS} events at once` },
        413,
      );
    }

    const batch = batchSchema.safeParse(body);
    if (!batch.success) {
      return c.json(
        {
          error: "Invalid events, so none were saved",
          issues: batch.error.issues.slice(0, 20).map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
      );
    }

    const serviceId = c.get("caller").service.id;
    const saved = await db
      .insert(events)
      .values(
        batch.data.map((event) => ({
          serviceId,
          eventId: event.event_id,
          type: event.type,
          level: event.level,
          message: event.message,
          data: event.data,
          occurredAt: event.occurred_at,
        })),
      )
      .onConflictDoNothing({ target: [events.serviceId, events.eventId] })
      .returning({ id: events.id });

    return c.json({ received: batch.data.length, saved: saved.length }, 202);
  },
);

export default eventRoutes;
