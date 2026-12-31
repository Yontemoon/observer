import { RETRY_MS } from "./constants.js";
import type { Job } from "./jobs/index.js";
import { runJob } from "./run-job.js";

/**
 * Runs a job now and then on its interval. The next run is only planned once
 * the last one ends, so a slow job never overlaps itself.
 */
function schedule(job: Job) {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let current = run();

  async function run() {
    const startedAt = Date.now();
    let intervalMs = job.intervalMs;
    try {
      await runJob(job);
    } catch (error) {
      console.error(`${job.name} failed:`, error);
      intervalMs = Math.min(intervalMs, RETRY_MS);
    }
    if (stopped) return;
    timer = setTimeout(
      () => {
        current = run();
      },
      Math.max(0, startedAt + intervalMs - Date.now()),
    );
  }

  /** Resolves once the run in progress, if any, has finished. */
  async function stop() {
    stopped = true;
    clearTimeout(timer);
    await current;
  }

  return { stop };
}

export { schedule };
