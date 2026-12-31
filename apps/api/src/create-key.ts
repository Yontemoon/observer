// Creates an ingest key, along with its project and service if they are new.
// Usage: pnpm --filter api key:create <project> <service> [--kind api] [--env production]
import "./env.js";
import process from "node:process";
import { parseArgs } from "node:util";
import { and, eq } from "drizzle-orm";
import { db } from "@repo/db/db";
import { ingestKeys, projects, services } from "@repo/db/schema";
import { generateKey } from "./keys.js";

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    kind: { type: "string", default: "api" },
    env: { type: "string", default: "production" },
  },
});
const [slug, serviceName] = positionals;

if (!slug || !serviceName) {
  console.error(
    "Usage: pnpm --filter api key:create <project> <service> [--kind api] [--env production]",
  );
  process.exit(1);
}

const { key, prefix, keyHash } = generateKey();

await db.transaction(async (tx) => {
  await tx
    .insert(projects)
    .values({ slug, name: slug })
    .onConflictDoNothing({ target: projects.slug });
  const [project] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.slug, slug));

  const service = {
    projectId: project!.id,
    name: serviceName,
    environment: options.env,
  };
  await tx
    .insert(services)
    .values({ ...service, kind: options.kind })
    .onConflictDoNothing({
      target: [services.projectId, services.name, services.environment],
    });
  const [saved] = await tx
    .select({ id: services.id })
    .from(services)
    .where(
      and(
        eq(services.projectId, service.projectId),
        eq(services.name, service.name),
        eq(services.environment, service.environment),
      ),
    );

  await tx.insert(ingestKeys).values({
    serviceId: saved!.id,
    name: "Created by script",
    prefix,
    keyHash,
  });
});
await db.$client.end();

console.log(
  `Ingest key for ${slug}/${serviceName} (${options.env}):\n\n${key}\n`,
);
console.log(
  "Save it now. Only its hash is stored, so it can't be shown again.",
);
