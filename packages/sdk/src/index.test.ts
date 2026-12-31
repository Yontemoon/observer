import { batchSchema } from "@repo/contract/events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  FLUSH_INTERVAL_MS,
  MAX_BODY_BYTES,
  MAX_QUEUED_EVENTS,
} from "./constants.js";
import { createObserver } from "./index.js";

type Reply = () => Response | Promise<Response>;

const accepted: Reply = () => new Response("{}", { status: 202 });
const unavailable: Reply = () => new Response("down", { status: 503 });

let bodies: string[];
let warnings: string[];
let reply: Reply;

const batches = () => bodies.map((body) => batchSchema.parse(JSON.parse(body)));
const types = () => batches().map((batch) => batch.map((event) => event.type));

/** Lets a send that a timer started finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const create = () => createObserver({ url: "http://api.test", key: "obs_key" });

function addMany(observer: ReturnType<typeof create>, count: number) {
  for (let i = 0; i < count; i += 1) observer.event(`event.${i}`);
}

beforeEach(() => {
  bodies = [];
  warnings = [];
  reply = accepted;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.spyOn(console, "warn").mockImplementation((text: string) => {
    warnings.push(text);
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    bodies.push(init?.body as string);
    return reply();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("sends after the interval", async () => {
  create().event("user.signup", { plan: "free" });
  vi.advanceTimersByTime(FLUSH_INTERVAL_MS - 1);
  expect(bodies.length).toBe(0);
  vi.advanceTimersByTime(1);
  await settle();
  expect(types()).toEqual([["user.signup"]]);
  expect(batches()[0]?.[0]?.data).toEqual({ plan: "free" });
});

test("sends at 20 events without waiting", async () => {
  const observer = create();
  addMany(observer, 19);
  expect(bodies.length).toBe(0);
  observer.event("last");
  await settle();
  expect(types()[0]?.length).toBe(20);
});

test("flush includes events added while another send is running", async () => {
  const observer = create();
  observer.event("first");
  const first = observer.flush();
  observer.event("second");
  await observer.flush();
  await first;
  expect(types()).toEqual([["first"], ["second"]]);
});

test("retries with the same ids, and only when the timer fires", async () => {
  const observer = create();
  reply = unavailable;
  observer.event("first");
  await observer.flush();
  addMany(observer, 30);
  await settle();
  expect(bodies.length).toBe(1);

  reply = accepted;
  vi.advanceTimersByTime(FLUSH_INTERVAL_MS * 2);
  await settle();
  const [failed, retried] = batches();
  expect(retried?.length).toBe(31);
  expect(retried?.[0]?.event_id).toBe(failed?.[0]?.event_id);
  expect(warnings.length).toBe(1);
});

test("a network error never reaches the app", async () => {
  const observer = create();
  reply = () => Promise.reject(new TypeError("fetch failed"));
  observer.event("first");
  await observer.flush();
  reply = accepted;
  await observer.flush();
  expect(bodies.length).toBe(2);
});

test("doesn't retry what the api refuses", async () => {
  const observer = create();
  reply = () => new Response("bad key", { status: 401 });
  observer.event("first");
  await observer.flush();
  await observer.flush();
  expect(bodies.length).toBe(1);
  expect(warnings[0]!).toMatch(/401 bad key/);
});

test("drops the oldest events when the queue is full", async () => {
  const observer = create();
  reply = unavailable;
  observer.event("oldest");
  await observer.flush();
  addMany(observer, MAX_QUEUED_EVENTS);

  bodies = [];
  reply = accepted;
  await observer.flush();
  const sent = types().flat();
  expect(sent.length).toBe(MAX_QUEUED_EVENTS);
  expect(sent[0]).toBe("event.0");
  expect(Math.max(...types().map((batch) => batch.length))).toBe(100);
});

test("splits batches that would be over the size limit", async () => {
  const observer = create();
  const text = "é".repeat(150_000);
  for (let i = 0; i < 7; i += 1) observer.event("big", { text });
  await observer.flush();
  expect(types().flat().length).toBe(7);
  const largest = Math.max(...bodies.map((body) => Buffer.byteLength(body)));
  expect(largest).toBeLessThanOrEqual(MAX_BODY_BYTES);
});

test("drops events the api would refuse and sends the rest", async () => {
  const observer = create();
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  const invalid = (value: unknown) => value as never;

  observer.event("");
  observer.event("\0");
  observer.event("x".repeat(201));
  observer.event(invalid(undefined));
  observer.event("circular", circular);
  observer.event("bigint", { id: 1n });
  observer.event("array", invalid([1]));
  observer.event("date", invalid(new Date()));
  observer.event("level", {}, { level: invalid("loud") });
  observer.event("message", {}, { message: invalid(1) });
  observer.event("when", {}, { occurredAt: new Date(Number.NaN) });
  observer.event("when", {}, { occurredAt: new Date(8.64e15) });
  observer.event("huge", { text: "x".repeat(MAX_BODY_BYTES) });
  expect(warnings.length).toBe(13);

  observer.event("good", {}, { message: "x".repeat(20_000) });
  await observer.flush();
  expect(types()).toEqual([["good"]]);
  expect(batches()[0]?.[0]?.message?.length).toBe(10_000);
});

test("keeps data as it was when the event happened", async () => {
  const observer = create();
  const data = { step: 1 };
  observer.event("job", data);
  data.step = 2;
  await observer.flush();
  expect(batches()[0]?.[0]?.data).toEqual({ step: 1 });
});

test("describes anything that can be thrown", async () => {
  const observer = create();
  observer.error(new TypeError("broke", { cause: new Error("why") }), {
    name: "kept",
  });
  observer.error("text");
  observer.error({ message: "plain", code: 7 });
  observer.error(undefined);
  await observer.flush();

  const [first, second, third, fourth] = batches()[0]!;
  expect(first?.level).toBe("error");
  expect(first?.message).toBe("broke");
  expect(first?.data.name).toBe("kept");
  const { name, stack, cause } = first?.data.error as Record<string, string>;
  expect(name).toBe("TypeError");
  expect(stack!).toMatch(/index\.test\.ts/);
  expect(cause).toBe("Error: why");
  expect(second?.message).toBe("text");
  expect(third?.message).toBe("plain");
  expect(third?.data.error).toEqual({ message: "plain", code: 7 });
  expect(fourth?.message).toBe("undefined");
});

test("does nothing without a key, and warns about bad settings", async () => {
  const quiet = createObserver({ url: "http://api.test", key: undefined });
  quiet.event("ignored");
  quiet.error(new Error("ignored"));
  await quiet.flush();
  expect(warnings.length).toBe(0);

  createObserver({ url: undefined, key: "obs_key" }).event("ignored");
  createObserver({ url: "not a url", key: "obs_key" }).event("ignored");
  createObserver({ url: "http://api.test", key: "obs_\nsecret" }).event("no");
  expect(warnings.length).toBe(3);
  expect(warnings.join()).not.toContain("secret");
  expect(bodies.length).toBe(0);
});
