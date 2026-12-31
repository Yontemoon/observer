ALTER TABLE "incidents" ADD COLUMN "down_alerted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "recovery_alerted_at" timestamp with time zone;