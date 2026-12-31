import { z } from "zod";

const LEVELS = ["debug", "info", "warn", "error", "fatal"] as const;

const MAX_EVENTS = 100;
const MAX_BODY_BYTES = 1_048_576;
const MAX_TYPE_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 10_000;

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

const eventSchema = z.object({
  /** Created by the sender and reused when it retries. */
  event_id: z.uuid(),
  type: z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(1).max(MAX_TYPE_LENGTH)),
  level: z.enum(LEVELS).default("info"),
  message: z.string().max(MAX_MESSAGE_LENGTH).transform(cleanText).nullish(),
  occurred_at: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value)),
  data: z
    .record(z.string(), z.unknown())
    .transform((data) => cleanJson(data) as Record<string, unknown>)
    .default({}),
});

const batchSchema = z.array(eventSchema).min(1);

/** An event as it is sent, before the api parses it. */
type EventInput = z.input<typeof eventSchema>;

export {
  batchSchema,
  eventSchema,
  LEVELS,
  MAX_BODY_BYTES,
  MAX_EVENTS,
  MAX_MESSAGE_LENGTH,
  MAX_TYPE_LENGTH,
};
export type { EventInput };
