import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

const serviceId = () =>
  uuid("service_id")
    .notNull()
    .references(() => services.id, { onDelete: "cascade" });

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  repoUrl: text("repo_url"),
  archivedAt: timestamptz("archived_at"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

/** A deployable part of a project: site, api, worker, cron. */
export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    environment: text("environment").notNull().default("production"),
    url: text("url"),
  },
  (t) => [unique().on(t.projectId, t.name, t.environment)],
);

/** How a service proves who it is when sending events. Only the hash is stored. */
export const ingestKeys = pgTable("ingest_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  serviceId: serviceId(),
  name: text("name").notNull(),
  /** First few characters of the key, safe to show in the dashboard. */
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  lastUsedAt: timestamptz("last_used_at"),
  revokedAt: timestamptz("revoked_at"),
});

// The descending indexes below use nullsFirst() because that is what a plain
// `order by x desc` means in Postgres. Drizzle defaults to NULLS LAST, which
// Postgres can't use to satisfy that ordering.

/** Pushed by projects: errors, deploys, signups, logs. */
export const events = pgTable(
  "events",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    serviceId: serviceId(),
    /** Created by the sender, so a retry can't save the same event twice. */
    eventId: uuid("event_id").notNull(),
    type: text("type").notNull(),
    level: text("level").notNull().default("info"),
    message: text("message"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamptz("occurred_at").notNull(),
    receivedAt: timestamptz("received_at").notNull().defaultNow(),
  },
  (t) => [
    unique("events_dedupe").on(t.serviceId, t.eventId),
    index().on(t.serviceId, t.occurredAt.desc().nullsFirst()),
    index().on(t.type, t.occurredAt.desc().nullsFirst()),
  ],
);

/** Uptime pings made by the observer. */
export const checkResults = pgTable(
  "check_results",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    serviceId: serviceId(),
    ok: boolean("ok").notNull(),
    statusCode: integer("status_code"),
    latencyMs: integer("latency_ms"),
    error: text("error"),
    checkedAt: timestamptz("checked_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.serviceId, t.checkedAt.desc().nullsFirst())],
);

/** One row per outage, with at most one open per service. */
export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: serviceId(),
    title: text("title").notNull(),
    openedAt: timestamptz("opened_at").notNull().defaultNow(),
    resolvedAt: timestamptz("resolved_at"),
  },
  (t) => [
    uniqueIndex("incidents_one_open_per_service")
      .on(t.serviceId)
      .where(sql`${t.resolvedAt} is null`),
  ],
);
