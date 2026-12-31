import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import * as schema from "@repo/db/schema";

export type Db = NodePgDatabase<typeof schema> & { $client: Pool };

/** Creates a connection pool, so call it once per process and share the result. */
export function createDb(databaseUrl: string): Db {
  return drizzle(databaseUrl, { schema });
}
