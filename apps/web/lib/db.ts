import { createDb, type Db } from "@repo/db/client";

// `next dev` reloads modules on every edit. Keeping the pool on globalThis
// stops each reload from opening new connections.
const cache = globalThis as typeof globalThis & { db?: Db };

export const db = (cache.db ??= createDb(process.env.DATABASE_URL!));
