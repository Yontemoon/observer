import {
  FLUSH_AT_EVENTS,
  FLUSH_INTERVAL_MS,
  MAX_BODY_BYTES,
  MAX_EVENTS,
  MAX_QUEUED_EVENTS,
  MAX_RETRY_DELAY_MS,
} from "./constants.js";
import type { Send } from "./send.js";
import type { SerializedEvent } from "./serialize.js";
import { warn } from "./warn.js";

type QueuedEvent = SerializedEvent & { number: number };

function createQueue(send: Send) {
  let queue: QueuedEvent[] = [];
  let lastNumber = 0;
  let sendUpTo = 0;
  let sending: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let warned = false;

  // Once per outage, so that a long one doesn't fill the host app's logs.
  function warnOnce(message: string) {
    if (!warned) warn(message);
    warned = true;
  }

  function stopTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  function startTimer() {
    if (timer !== undefined) return;
    const delay = Math.min(
      FLUSH_INTERVAL_MS * 2 ** failures,
      MAX_RETRY_DELAY_MS,
    );
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delay);
    // A waiting timer shouldn't keep the host app from exiting. Some edge
    // runtimes return a number here instead of an object.
    (timer as { unref?: () => void }).unref?.();
  }

  function dropOldest() {
    const extra = queue.length - MAX_QUEUED_EVENTS;
    if (extra <= 0) return;
    queue = queue.slice(extra);
    warnOnce("The queue is full, so the oldest events are being dropped.");
  }

  function takeBatch() {
    let count = 0;
    let bytes = 2;
    for (const event of queue) {
      bytes += event.bytes + 1;
      if (count === MAX_EVENTS || bytes > MAX_BODY_BYTES + 1) break;
      count += 1;
    }
    return queue.splice(0, count);
  }

  async function sendQueued() {
    try {
      while (queue[0] && queue[0].number <= sendUpTo) {
        const batch = takeBatch();
        const result = await send(`[${batch.map((e) => e.json).join(",")}]`);

        if (result.status === "retry") {
          queue = [...batch, ...queue];
          dropOldest();
          failures += 1;
          warnOnce(`Couldn't send events, will retry: ${result.reason}`);
          stopTimer();
          startTimer();
          return;
        }
        failures = 0;
        if (result.status === "rejected") {
          warnOnce(`The api refused events: ${result.reason}`);
        } else {
          warned = false;
        }
      }
    } finally {
      // Cleared here and not in a `.finally()`, which would run a moment later
      // and let a flush() in between miss the events added before it.
      sending = undefined;
    }
  }

  function flush(): Promise<void> {
    if (sending === undefined && queue.length === 0) return Promise.resolve();
    // Only what is queued now, or a busy app would keep this going forever.
    sendUpTo = lastNumber;
    if (sending === undefined) {
      stopTimer();
      sending = sendQueued();
    }
    return sending;
  }

  function add(event: SerializedEvent) {
    lastNumber += 1;
    queue.push({ ...event, number: lastNumber });
    dropOldest();
    // After a failure only the timer sends, or every new event would retry.
    if (queue.length >= FLUSH_AT_EVENTS && failures === 0) void flush();
    else startTimer();
  }

  return { add, flush };
}

export { createQueue };
