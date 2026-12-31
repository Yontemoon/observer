import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { batchSchema } from "@repo/contract/events";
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
  mock.timers.enable({ apis: ["setTimeout"] });
  mock.method(console, "warn", (text: string) => warnings.push(text));
  mock.method(globalThis, "fetch", async (_url: URL, init: RequestInit) => {
    bodies.push(init.body as string);
    return reply();
  });
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test("sends after the interval", async () => {
  create().event("user.signup", { plan: "free" });
  mock.timers.tick(FLUSH_INTERVAL_MS - 1);
  assert.equal(bodies.length, 0);
  mock.timers.tick(1);
  await settle();
  assert.deepEqual(types(), [["user.signup"]]);
  assert.deepEqual(batches()[0]?.[0]?.data, { plan: "free" });
});

test("sends at 20 events without waiting", async () => {
  const observer = create();
  addMany(observer, 19);
  assert.equal(bodies.length, 0);
  observer.event("last");
  await settle();
  assert.equal(types()[0]?.length, 20);
});

test("flush includes events added while another send is running", async () => {
  const observer = create();
  observer.event("first");
  const first = observer.flush();
  observer.event("second");
  await observer.flush();
  await first;
  assert.deepEqual(types(), [["first"], ["second"]]);
});

test("retries with the same ids, and only when the timer fires", async () => {
  const observer = create();
  reply = unavailable;
  observer.event("first");
  await observer.flush();
  addMany(observer, 30);
  await settle();
  assert.equal(bodies.length, 1);

  reply = accepted;
  mock.timers.tick(FLUSH_INTERVAL_MS * 2);
  await settle();
  const [failed, retried] = batches();
  assert.equal(retried?.length, 31);
  assert.equal(retried?.[0]?.event_id, failed?.[0]?.event_id);
  assert.equal(warnings.length, 1);
});

test("a network error never reaches the app", async () => {
  const observer = create();
  reply = () => Promise.reject(new TypeError("fetch failed"));
  observer.event("first");
  await observer.flush();
  reply = accepted;
  await observer.flush();
  assert.equal(bodies.length, 2);
});

test("doesn't retry what the api refuses", async () => {
  const observer = create();
  reply = () => new Response("bad key", { status: 401 });
  observer.event("first");
  await observer.flush();
  await observer.flush();
  assert.equal(bodies.length, 1);
  assert.match(warnings[0]!, /401 bad key/);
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
  assert.equal(sent.length, MAX_QUEUED_EVENTS);
  assert.equal(sent[0], "event.0");
  assert.ok(types().every((batch) => batch.length <= 100));
});

test("splits batches that would be over the size limit", async () => {
  const observer = create();
  const text = "é".repeat(150_000);
  for (let i = 0; i < 7; i += 1) observer.event("big", { text });
  await observer.flush();
  assert.equal(types().flat().length, 7);
  assert.ok(bodies.every((body) => Buffer.byteLength(body) <= MAX_BODY_BYTES));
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
  assert.equal(warnings.length, 13);

  observer.event("good", {}, { message: "x".repeat(20_000) });
  await observer.flush();
  assert.deepEqual(types(), [["good"]]);
  assert.equal(batches()[0]?.[0]?.message?.length, 10_000);
});

test("keeps data as it was when the event happened", async () => {
  const observer = create();
  const data = { step: 1 };
  observer.event("job", data);
  data.step = 2;
  await observer.flush();
  assert.deepEqual(batches()[0]?.[0]?.data, { step: 1 });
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
  assert.equal(first?.level, "error");
  assert.equal(first?.message, "broke");
  assert.equal(first?.data.name, "kept");
  const { name, stack, cause } = first?.data.error as Record<string, string>;
  assert.equal(name, "TypeError");
  assert.match(stack!, /index\.test\.ts/);
  assert.equal(cause, "Error: why");
  assert.equal(second?.message, "text");
  assert.equal(third?.message, "plain");
  assert.deepEqual(third?.data.error, { message: "plain", code: 7 });
  assert.equal(fourth?.message, "undefined");
});

test("does nothing without a key, and warns about bad settings", async () => {
  const quiet = createObserver({ url: "http://api.test", key: undefined });
  quiet.event("ignored");
  quiet.error(new Error("ignored"));
  await quiet.flush();
  assert.equal(warnings.length, 0);

  createObserver({ url: undefined, key: "obs_key" }).event("ignored");
  createObserver({ url: "not a url", key: "obs_key" }).event("ignored");
  createObserver({ url: "http://api.test", key: "obs_\nsecret" }).event("no");
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((text) => !text.includes("secret")));
  assert.equal(bodies.length, 0);
});
