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
    /** Null until the alert is delivered, so one that failed can be sent again. */
    downAlertedAt: timestamptz("down_alerted_at"),
    recoveryAlertedAt: timestamptz("recovery_alerted_at"),
  },
  (t) => [
    uniqueIndex("incidents_one_open_per_service")
      .on(t.serviceId)
      .where(sql`${t.resolvedAt} is null`),
  ],
);

// Tables for Better Auth, which is set up in apps/web/lib/auth.ts. It finds
// columns by property name, so keep these names in step with its docs.

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: timestamptz("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

/** A way to sign in. For email and password, this row holds the password hash. */
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
    scope: text("scope"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)],
);

/** Short-lived tokens, such as password resets. */
export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [index().on(t.identifier)],
);
