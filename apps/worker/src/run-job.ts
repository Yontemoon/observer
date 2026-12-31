import process from "node:process";
import { db } from "@repo/db/db";
import { JOB_TIMEOUT_MS } from "./constants.js";
import type { Job } from "./jobs/index.js";

/**
 * Runs a job unless another worker is already running it, which happens while a
 * deploy overlaps the old one. Postgres drops the lock by itself if the worker
 * holding it dies.
 */
async function runJob(job: Job) {
  // Nothing else ends a query that never returns, and the timer waits for the
  // job, so without this one stuck query would quietly stop all checks.
  const watchdog = setTimeout(() => {
    console.error(`${job.name} is stuck, so the worker is exiting to restart`);
    process.exit(1);
  }, JOB_TIMEOUT_MS);

  try {
    // The lock belongs to one connection, so it needs its own from the pool.
    const client = await db.$client.connect();
    let lostConnection: Error | undefined;
    // The pool only listens for errors on idle connections. Without this,
    // losing this one during a job would crash the worker.
    const onError = (error: Error) => {
      lostConnection = error;
    };
    client.on("error", onError);
    try {
      const key = `observer-worker:${job.name}`;
      const { rows } = await client.query<{ locked: boolean }>(
        "select pg_try_advisory_lock(hashtext($1)) as locked",
        [key],
      );
      if (!rows[0]?.locked) {
        console.log(`Skipped ${job.name}: another worker is running it`);
        return;
      }
      try {
        await job.run();
      } finally {
        await client
          .query("select pg_advisory_unlock(hashtext($1))", [key])
          .catch((error: Error) => {
            lostConnection ??= error;
          });
      }
    } finally {
      client.off("error", onError);
      // Passing an error closes the connection instead of reusing it, which
      // also frees the lock if unlocking failed.
      client.release(lostConnection);
    }
  } finally {
    clearTimeout(watchdog);
  }
}

export { runJob };
