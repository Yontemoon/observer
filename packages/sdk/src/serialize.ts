import type { EventInput } from "@repo/contract/events";
import {
  LEVELS,
  MAX_BODY_BYTES,
  MAX_MESSAGE_LENGTH,
  MAX_TYPE_LENGTH,
} from "./constants.js";
import type { EventData, EventOptions } from "./types.js";

type SerializedEvent = { json: string; bytes: number };

// Room for the brackets around a batch.
const MAX_EVENT_BYTES = MAX_BODY_BYTES - 2;

function serializeData(data: EventData) {
  const json = JSON.stringify(data);
  // Checked after serializing, because toJSON can turn an object into anything.
  if (!json?.startsWith("{")) throw new Error("data is not an object");
  return json;
}

/**
 * Turns an event into JSON the api will accept, or throws. The api rejects a
 * whole batch over one bad event, so a bad one must never reach the queue.
 * Serializing right away also means that later changes to `data` don't matter.
 */
function serializeEvent(
  type: string,
  data: EventData = {},
  { level = "info", message, occurredAt = new Date() }: EventOptions = {},
): SerializedEvent {
  // The api removes null characters before it checks the length.
  const typeLength =
    typeof type === "string" ? type.replaceAll("\0", "").length : 0;
  if (typeLength < 1 || typeLength > MAX_TYPE_LENGTH) {
    throw new Error(`type must be 1 to ${MAX_TYPE_LENGTH} characters`);
  }
  if (!LEVELS.includes(level)) {
    throw new Error(`level must be one of ${LEVELS.join(", ")}`);
  }
  if (message != null && typeof message !== "string") {
    throw new Error("message is not a string");
  }

  // The api can't store dates outside of these years.
  const occurred_at = occurredAt.toISOString();
  if (!/^(?!0000)\d{4}-/.test(occurred_at)) {
    throw new Error("occurredAt must be in the years 1 to 9999");
  }

  const event = {
    event_id: crypto.randomUUID(),
    type,
    level,
    message: message?.slice(0, MAX_MESSAGE_LENGTH),
    occurred_at,
  } satisfies EventInput;

  const json = `${JSON.stringify(event).slice(0, -1)},"data":${serializeData(data)}}`;
  const bytes = new TextEncoder().encode(json).byteLength;
  if (bytes > MAX_EVENT_BYTES) throw new Error("it is over 1 MB");
  return { json, bytes };
}

/**
 * What to send for a thrown value, which in JavaScript can be anything. Errors
 * are recognized by shape, because `instanceof` misses those from another realm.
 */
function describeError(thrown: unknown) {
  if (typeof thrown !== "object" || thrown === null) {
    return { message: String(thrown), error: {} };
  }
  const { name, message, stack, cause } = thrown as Partial<Error>;
  if (typeof message !== "string") {
    return { message: "A value that isn't an error was thrown", error: thrown };
  }
  if (typeof stack !== "string") return { message, error: thrown };
  return {
    message,
    error: {
      name,
      stack,
      ...(cause == null ? {} : { cause: String(cause) }),
    },
  };
}

export { describeError, serializeEvent };
export type { SerializedEvent };
