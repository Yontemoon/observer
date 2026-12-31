DROP INDEX "incidents_one_open_per_service";--> statement-breakpoint
CREATE UNIQUE INDEX "incidents_one_open_per_service" ON "incidents" ("service_id") WHERE "resolved_at" is null;