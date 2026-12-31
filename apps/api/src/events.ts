import { z } from "zod";

export const MAX_EVENTS = 100;
export const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Drops what Postgres can't store: null characters, and emoji cut in half by a
 * sender that shortened a message. Without this, one such string would make
 * the whole batch fail.
 */
function cleanText(text: string) {
  return text.replaceAll("\0", "").toWellFormed();
}

function cleanJson(value: unknown): unknown {
  if (typeof value === "string") return cleanText(value);
  if (Array.isArray(value)) return value.map(cleanJson);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [cleanText(k), cleanJson(v)]),
    );
  }
  return value;
}

export const eventSchema = z.object({
  /** Created by the sender and reused when it retries. */
  event_id: z.uuid(),
  type: z.string().transform(cleanText).pipe(z.string().min(1).max(200)),
  level: z.enum(["debug", "info", "warn", "error", "fatal"]).default("info"),
  message: z.string().max(10_000).transform(cleanText).nullish(),
  occurred_at: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value)),
  data: z
    .record(z.string(), z.unknown())
    .transform((data) => cleanJson(data) as Record<string, unknown>)
    .default({}),
});

export const batchSchema = z.array(eventSchema).min(1);
