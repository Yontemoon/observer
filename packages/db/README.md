# @repo/db

Postgres schema, client and migrations, built with Drizzle.

```ts
import { createDb } from "@repo/db/client";
import { events } from "@repo/db/schema";

const db = createDb(process.env.DATABASE_URL!);
```

## Changing the schema

Copy `.env.example` to `.env` and set `DATABASE_URL`. Then, from the repo root:

1. Edit `src/schema.ts`.
2. Run `pnpm --filter @repo/db db:generate` to write a migration. This needs no database.
3. Review the SQL in `migrations/` and commit it.
4. Run `pnpm --filter @repo/db db:migrate` to apply it.

`pnpm --filter @repo/db db:studio` opens a browser for the data.
