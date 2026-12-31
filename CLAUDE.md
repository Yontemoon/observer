@AGENTS.md

### Repo

- `apps/web` is the Next.js dashboard, `apps/api` is the Hono API that receives events, `apps/worker` checks sites and records incidents on a timer, and `packages/db` has the Drizzle schema and migrations.
- `packages/contract` has the rules for an event, shared by the api and the SDK. `packages/sdk` is what other projects install, so it may only `import type` from the contract, and must work without anything else from this repo.
- Before calling work done, run `pnpm check-types`, `pnpm lint` and `pnpm exec prettier --check` on the files you changed.
- The development database is hosted on Railway, not local, so `db:migrate` changes a remote database. To change the schema, follow `packages/db/README.md`.

### API

- Each route has its own file in `apps/api/src/routes`, and `app.ts` only mounts them.
- Named constants go in `apps/api/src/constants.ts`.
- Relative imports end in `.js`, because the build runs directly on Node.

### Typescript

- **General:**
  - Prefer kebab case for ALL TS and TSX files.
  - Comments explain **why**, not what. No comments that just describe the code.
- **Exports:**
  - Prefer a single export list at the bottom of the file (`export { hashKey, generateKey }`) over `export` on each declaration. Exported types go in a matching `export type { ... }` list. See `apps/api/src/constants.ts`.
  - Exception: files that a framework or tool loads by name keep the form it expects. That means Next.js files such as `page.tsx`, `layout.tsx` and `route.ts`, and config files such as `drizzle.config.ts`.
  - Exception: each file in `apps/api/src/routes` default-exports its Hono router.
- **Types & declarations:**
  - Prefer `type` over `interface`.
