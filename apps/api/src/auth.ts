import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { db } from "@repo/db/db";
import { ingestKeys, projects, services } from "@repo/db/schema";
import { hashKey } from "./keys.js";

async function findCaller(key: string) {
  const [caller] = await db
    .select({
      keyId: ingestKeys.id,
      project: { id: projects.id, slug: projects.slug, name: projects.name },
      service: {
        id: services.id,
        name: services.name,
        kind: services.kind,
        environment: services.environment,
      },
    })
    .from(ingestKeys)
    .innerJoin(services, eq(ingestKeys.serviceId, services.id))
    .innerJoin(projects, eq(services.projectId, projects.id))
    .where(
      and(eq(ingestKeys.keyHash, hashKey(key)), isNull(ingestKeys.revokedAt)),
    );
  return caller;
}

/** Saved at most once a minute per key, so a busy service doesn't write it on every request. */
async function recordUse(keyId: string) {
  await db
    .update(ingestKeys)
    .set({ lastUsedAt: sql`now()` })
    .where(
      and(
        eq(ingestKeys.id, keyId),
        or(
          isNull(ingestKeys.lastUsedAt),
          lt(ingestKeys.lastUsedAt, sql`now() - interval '1 minute'`),
        ),
      ),
    );
}

export type Caller = NonNullable<Awaited<ReturnType<typeof findCaller>>>;

/** Requires `Authorization: Bearer <ingest key>`. The key decides which service is calling. */
export const requireIngestKey = createMiddleware<{
  Variables: { caller: Caller };
}>(async (c, next) => {
  const key = c.req.header("Authorization")?.match(/^Bearer +(\S+)$/i)?.[1];
  const caller = key ? await findCaller(key) : undefined;
  if (!caller) {
    c.header("WWW-Authenticate", "Bearer");
    return c.json({ error: "Missing or invalid ingest key" }, 401);
  }
  await recordUse(caller.keyId);
  c.set("caller", caller);
  await next();
});
