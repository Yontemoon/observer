import { lt } from "drizzle-orm";
import { db } from "@repo/db/db";
import { checkResults, events } from "@repo/db/schema";
import {
  CHECK_RESULTS_KEPT_DAYS,
  DAY_MS,
  EVENTS_KEPT_DAYS,
} from "../constants.js";

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY_MS);
}

/** Deletes pings and events that are past their keep time. */
async function cleanUp() {
  const pings = await db
    .delete(checkResults)
    .where(lt(checkResults.checkedAt, daysAgo(CHECK_RESULTS_KEPT_DAYS)));
  // Not occurredAt, which the sender sets. A wrong clock there would delete an
  // event that has only just arrived.
  const oldEvents = await db
    .delete(events)
    .where(lt(events.receivedAt, daysAgo(EVENTS_KEPT_DAYS)));
  console.log(
    `Deleted ${pings.rowCount} old pings and ${oldEvents.rowCount} old events`,
  );
}

export { cleanUp };
