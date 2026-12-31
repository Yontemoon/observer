# @repo/db

Postgres schema, client and migrations, built with Drizzle.

```ts
import { db } from "@repo/db/db";
import { events } from "@repo/db/schema";

const latest = await db.select().from(events).limit(10);
```

`db` connects to `DATABASE_URL`, which the app that imports it has to set.

## Changing the schema

Copy `.env.example` to `.env` and set `DATABASE_URL`. Then, from the repo root:

1. Edit `src/schema.ts`.
2. Run `pnpm --filter @repo/db db:generate` to write a migration. This needs no database.
3. Review the SQL in `migrations/` and commit it.
4. Run `pnpm --filter @repo/db db:migrate` to apply it.

`pnpm --filter @repo/db db:studio` opens a browser for the data.
