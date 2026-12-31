import { createQueue } from "./queue.js";
import { createSend, type Send } from "./send.js";
import { describeError, serializeEvent } from "./serialize.js";
import type {
  EventData,
  EventOptions,
  Level,
  Observer,
  ObserverOptions,
} from "./types.js";
import { warn } from "./warn.js";

const disabled: Observer = {
  event() {},
  error() {},
  async flush() {},
};

function createObserver({ url, key }: ObserverOptions): Observer {
  if (!key) return disabled;
  if ("window" in globalThis && "document" in globalThis) {
    warn("Nothing is sent from a browser, because anyone could read the key.");
    return disabled;
  }
  if (!url) {
    warn("Nothing is sent, because there is a key but no url.");
    return disabled;
  }

  let send: Send;
  try {
    send = createSend(url, key.trim());
  } catch {
    // The error is left out because its text can contain the key.
    warn("Nothing is sent, because the url or key isn't valid.");
    return disabled;
  }
  const queue = createQueue(send);

  function event(type: string, data?: EventData, options?: EventOptions) {
    try {
      queue.add(serializeEvent(type, data, options));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unreadable data";
      const name = typeof type === "string" ? type.slice(0, 50) : typeof type;
      warn(`Dropped a "${name}" event: ${reason}`);
    }
  }

  function error(thrown: unknown, data?: EventData) {
    try {
      const described = describeError(thrown);
      event(
        "error",
        { ...data, error: described.error },
        { level: "error", message: described.message },
      );
    } catch {
      warn("Dropped an error that couldn't be read.");
    }
  }

  return { event, error, flush: queue.flush };
}

export { createObserver };
export type { EventData, EventOptions, Level, Observer, ObserverOptions };
