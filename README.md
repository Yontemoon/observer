# Observer

Collects events and uptime from my projects, to show them in one dashboard.

So far it receives events, checks sites and records incidents. The dashboard
only has sign-in, and doesn't show any of that data yet.

## What's inside

| Path                                     | What it is                                                                    |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `apps/web`                               | The dashboard, built with Next.js and Better Auth                             |
| [`apps/api`](apps/api)                   | A Hono API that my projects send events to, each service with its own key     |
| [`apps/worker`](apps/worker)             | Checks every minute whether sites are up, records incidents, deletes old data |
| [`packages/db`](packages/db)             | The Postgres schema, client and migrations, built with Drizzle                |
| [`packages/contract`](packages/contract) | The rules for an event, shared by the api and the SDK                         |
| [`packages/sdk`](packages/sdk)           | What my projects install to send events. Not published yet                    |
| `packages/eslint-config`                 | Shared ESLint config                                                          |
| `packages/typescript-config`             | Shared TypeScript config                                                      |

The apps don't call each other. They share one Postgres database.

## Run it locally

You need Node 24 or newer and pnpm. The development database is on Railway: copy
`DATABASE_PUBLIC_URL` from the Postgres service's variables there.

```sh
pnpm install
cp packages/db/.env.example packages/db/.env   # then fill in DATABASE_URL
cp apps/api/.env.example apps/api/.env         # then fill in DATABASE_URL
cp apps/worker/.env.example apps/worker/.env   # then fill in DATABASE_URL
cp apps/web/.env.example apps/web/.env.local   # then fill in DATABASE_URL and BETTER_AUTH_SECRET
pnpm --filter @repo/db db:migrate
pnpm --filter web dev
```

Open http://localhost:3000 and create your account. Sign-up closes after the
first one, so do this straight away on any public deployment.

To run the others, each in its own terminal:

```sh
pnpm --filter api dev      # http://localhost:3001
pnpm --filter worker dev
```

`pnpm dev` starts all three at once. The worker deletes old pings and events as
soon as it starts, from whichever database its `DATABASE_URL` points to.

## Common tasks

| Task                              | Command or guide                                          |
| --------------------------------- | --------------------------------------------------------- |
| Check types                       | `pnpm check-types`                                        |
| Lint                              | `pnpm lint`                                               |
| Format                            | `pnpm format`                                             |
| Build everything                  | `pnpm build`                                              |
| Connect a project and send events | [apps/api](apps/api/README.md#ingest-keys)                |
| Send events from a project        | [packages/sdk](packages/sdk/README.md)                    |
| Test the SDK                      | `pnpm --filter @yontemoon/observer test`                  |
| Change the database schema        | [packages/db](packages/db/README.md#changing-the-schema)  |
| Run a worker job by hand          | [apps/worker](apps/worker/README.md#jobs)                 |
| Deploy the worker                 | [apps/worker](apps/worker/README.md#deploying-to-railway) |
