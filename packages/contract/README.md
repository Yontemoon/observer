# @repo/contract

The rules for an event, shared by the api that receives events and the SDK that
sends them.

```ts
import { batchSchema, MAX_EVENTS } from "@repo/contract/events";
```

This package is private to the repo. The SDK is installed outside it, so it may
only use `import type` from here. It keeps its own copy of the limits, and
`pnpm check-types` fails if they differ from these.
