import process from "node:process";
import { and, asc, eq, gt, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "@repo/db/db";
import { incidents, projects, services } from "@repo/db/schema";
import { MINUTE_MS, RECOVERY_ALERT_WINDOW_MS } from "../constants.js";
import { sendDiscordMessage } from "../discord.js";

function findPendingAlerts() {
  return db
    .select({
      incidentId: incidents.id,
      title: incidents.title,
      openedAt: incidents.openedAt,
      resolvedAt: incidents.resolvedAt,
      project: projects.name,
      service: services.name,
      environment: services.environment,
      url: services.url,
    })
    .from(incidents)
    .innerJoin(services, eq(incidents.serviceId, services.id))
    .innerJoin(projects, eq(services.projectId, projects.id))
    .where(
      and(
        isNull(projects.archivedAt),
        or(
          and(isNull(incidents.resolvedAt), isNull(incidents.downAlertedAt)),
          and(
            isNotNull(incidents.resolvedAt),
            isNull(incidents.recoveryAlertedAt),
            gt(
              incidents.resolvedAt,
              new Date(Date.now() - RECOVERY_ALERT_WINDOW_MS),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(incidents.openedAt));
}

type PendingAlert = Awaited<ReturnType<typeof findPendingAlerts>>[number];

function formatDuration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

function formatAlert(alert: PendingAlert) {
  const name = `**${alert.project} / ${alert.service}** (${alert.environment})`;
  // Discord shows <t:...> in the reader's own time zone, and the brackets
  // around the URL stop it from adding a preview of the site.
  const openedAt = `<t:${Math.floor(alert.openedAt.getTime() / 1000)}:f>`;
  const link = alert.url ? `\n<${alert.url}>` : "";
  if (alert.resolvedAt) {
    const duration = formatDuration(
      alert.resolvedAt.getTime() - alert.openedAt.getTime(),
    );
    return `🟢 ${name} is back up\nIt was down for ${duration}, from ${openedAt}${link}`;
  }
  return `🔴 ${name}\n${alert.title}, since ${openedAt}${link}`;
}

/**
 * Sends what each incident still owes. An alert is marked as sent only after
 * Discord accepts it, so one that fails goes out with the next run instead.
 */
async function sendAlerts() {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  for (const alert of await findPendingAlerts()) {
    await sendDiscordMessage(webhookUrl, formatAlert(alert));
    await db
      .update(incidents)
      .set(
        alert.resolvedAt
          ? { recoveryAlertedAt: new Date() }
          : { downAlertedAt: new Date() },
      )
      .where(eq(incidents.id, alert.incidentId));
  }
}

export { sendAlerts };
