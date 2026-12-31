import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  notExists,
  sql,
} from "drizzle-orm";
import { db } from "@repo/db/db";
import { checkResults, incidents, projects, services } from "@repo/db/schema";
import {
  FAILURES_TO_OPEN,
  MIN_CHECK_GAP_MS,
  REQUEST_TIMEOUT_MS,
  STREAK_WINDOW_MS,
  SUCCESSES_TO_RESOLVE,
} from "../constants.js";
import { describeRequestError } from "../request-error.js";

type Site = { id: string; url: string };

/**
 * Leaves out sites that were just checked. The job lock only stops two workers
 * from checking at the same moment, not one right after the other in a deploy.
 */
async function findDueSites(): Promise<Site[]> {
  const recentCheck = db
    .select({ one: sql`1` })
    .from(checkResults)
    .where(
      and(
        eq(checkResults.serviceId, services.id),
        gt(checkResults.checkedAt, new Date(Date.now() - MIN_CHECK_GAP_MS)),
      ),
    );
  const rows = await db
    .select({ id: services.id, url: services.url })
    .from(services)
    .innerJoin(projects, eq(services.projectId, projects.id))
    .where(
      and(
        isNotNull(services.url),
        isNull(projects.archivedAt),
        notExists(recentCheck),
      ),
    );
  return rows.flatMap(({ id, url }) => (url ? [{ id, url }] : []));
}

async function ping(url: string) {
  const checkedAt = new Date();
  const start = performance.now();
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "observer-worker" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - start);
    // Only the status matters, and an unread body would hold the connection
    // open. Failing to cancel says nothing about whether the site is up.
    await response.body?.cancel().catch(() => {});
    return {
      checkedAt,
      ok: response.ok,
      statusCode: response.status,
      latencyMs,
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    return { checkedAt, ok: false, error: describeRequestError(error) };
  }
}

/**
 * Works from the saved pings rather than a count in memory, so a restart in the
 * middle of an outage doesn't start the count again.
 */
async function updateIncident(serviceId: string) {
  const recent = await db
    .select({
      ok: checkResults.ok,
      error: checkResults.error,
      checkedAt: checkResults.checkedAt,
    })
    .from(checkResults)
    .where(
      and(
        eq(checkResults.serviceId, serviceId),
        gt(checkResults.checkedAt, new Date(Date.now() - STREAK_WINDOW_MS)),
      ),
    )
    .orderBy(desc(checkResults.checkedAt))
    .limit(Math.max(FAILURES_TO_OPEN, SUCCESSES_TO_RESOLVE));

  const failures = recent.slice(0, FAILURES_TO_OPEN);
  if (
    failures.length === FAILURES_TO_OPEN &&
    failures.every((result) => !result.ok)
  ) {
    await db
      .insert(incidents)
      .values({
        serviceId,
        title: `Down: ${failures[0]!.error}`,
        openedAt: failures.at(-1)!.checkedAt,
      })
      // The unique index allows one open incident per service, so this does
      // nothing for the rest of an outage.
      .onConflictDoNothing();
    return;
  }

  const successes = recent.slice(0, SUCCESSES_TO_RESOLVE);
  if (
    successes.length === SUCCESSES_TO_RESOLVE &&
    successes.every((result) => result.ok)
  ) {
    await db
      .update(incidents)
      .set({ resolvedAt: successes.at(-1)!.checkedAt })
      .where(
        and(eq(incidents.serviceId, serviceId), isNull(incidents.resolvedAt)),
      );
  }
}

async function checkSite(site: Site) {
  const result = await ping(site.url);
  await db.insert(checkResults).values({ serviceId: site.id, ...result });
  await updateIncident(site.id);
}

/** Pings every site that is due, then opens or resolves its incident. */
async function checkSites() {
  const sites = await findDueSites();
  const outcomes = await Promise.allSettled(sites.map(checkSite));
  const errors = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  if (errors.length > 0) {
    throw new AggregateError(
      errors,
      `Could not save ${errors.length} of ${sites.length} checks`,
    );
  }
}

export { checkSites };
