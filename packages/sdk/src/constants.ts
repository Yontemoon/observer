import type * as contract from "@repo/contract/events";

// The contract isn't published, so its values are copied here. `satisfies`
// makes check-types fail if a copy no longer matches.
const LEVELS = [
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
] as const satisfies typeof contract.LEVELS;
const MAX_EVENTS = 100 satisfies typeof contract.MAX_EVENTS;
const MAX_BODY_BYTES = 1_048_576 satisfies typeof contract.MAX_BODY_BYTES;
const MAX_TYPE_LENGTH = 200 satisfies typeof contract.MAX_TYPE_LENGTH;
const MAX_MESSAGE_LENGTH = 10_000 satisfies typeof contract.MAX_MESSAGE_LENGTH;

const FLUSH_INTERVAL_MS = 5000;
const FLUSH_AT_EVENTS = 20;
const MAX_RETRY_DELAY_MS = 60_000;
const REQUEST_TIMEOUT_MS = 3000;
const MAX_QUEUED_EVENTS = 1000;

export {
  FLUSH_AT_EVENTS,
  FLUSH_INTERVAL_MS,
  LEVELS,
  MAX_BODY_BYTES,
  MAX_EVENTS,
  MAX_MESSAGE_LENGTH,
  MAX_QUEUED_EVENTS,
  MAX_RETRY_DELAY_MS,
  MAX_TYPE_LENGTH,
  REQUEST_TIMEOUT_MS,
};
