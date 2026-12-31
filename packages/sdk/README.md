# @yontemoon/observer

Sends events and errors from a server to my observer. It has no dependencies
and needs Node 20 or newer.

```sh
npm install @yontemoon/observer
```

```ts
import { createObserver } from "@yontemoon/observer";

const observer = createObserver({
  url: process.env.OBSERVER_URL,
  key: process.env.OBSERVER_KEY,
});

observer.event("user.signup", { plan: "free" });
observer.event(
  "disk.low",
  { free: 512 },
  { level: "warn", message: "Low disk" },
);
observer.error(err, { route: "/films" });
```

Create it once and share it, because each observer has its own queue.

Use it on the server only. In a browser anyone could read the key, so there it
sends nothing. Without a `key` it also does nothing, which keeps local
development quiet.

## Flushing

Events are sent every 5 seconds, or as soon as 20 are waiting. A waiting event
doesn't keep the process running, so flush before a script exits or a
serverless function returns:

```ts
await observer.flush();
```

In Next.js, this does it without making the visitor wait:

```ts
import { after } from "next/server";

after(() => observer.flush());
```

## When something goes wrong

It never throws into your app. Problems are logged with `console.warn`.

- **The api is down or slow:** a request gives up after 3 seconds. Its events
  are sent again later, first after 10 seconds and then up to a minute apart.
  They keep their ids, so none is saved twice.
- **The queue is full:** past 1,000 waiting events, the oldest are dropped.
- **The api refuses a request**, such as for a revoked key: those events are
  dropped.
- **An event is invalid:** only that event is dropped. A type is 1 to 200
  characters, `data` is an object that can be turned into JSON, and one event is
  at most 1 MB. A message over 10,000 characters is shortened.
