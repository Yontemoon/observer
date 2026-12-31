import type { LEVELS } from "./constants.js";

type Level = (typeof LEVELS)[number];

type EventData = Record<string, unknown>;

type EventOptions = {
  /** Defaults to `info`. */
  level?: Level | undefined;
  /** Shortened if it is over 10,000 characters. */
  message?: string | undefined;
  /** Defaults to now. */
  occurredAt?: Date | undefined;
};

type ObserverOptions = {
  /** Where the observer api runs, such as `https://observer.example.com`. */
  url: string | undefined;
  /** This service's ingest key. Without one, nothing is sent. */
  key: string | undefined;
};

type Observer = {
  /** Queues an event. Never throws. */
  event: (type: string, data?: EventData, options?: EventOptions) => void;
  /** Queues an `error` event for anything that was thrown. Never throws. */
  error: (error: unknown, data?: EventData) => void;
  /**
   * Sends what is queued now. Await it before a serverless function returns or
   * a script exits. Never rejects: events that couldn't be sent stay queued.
   */
  flush: () => Promise<void>;
};

export type { EventData, EventOptions, Level, Observer, ObserverOptions };
