const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const CHECK_INTERVAL_MS = MINUTE_MS;
const CLEAN_UP_INTERVAL_MS = DAY_MS;
/** How soon to try again after a job fails, if its interval is longer than this. */
const RETRY_MS = MINUTE_MS;
/** Far longer than any job should take, so reaching it means the job is stuck. */
const JOB_TIMEOUT_MS = 5 * MINUTE_MS;

const REQUEST_TIMEOUT_MS = 10 * SECOND_MS;
/** Less than the check interval, so that a timer firing early doesn't skip a check. */
const MIN_CHECK_GAP_MS = 30 * SECOND_MS;

const FAILURES_TO_OPEN = 3;
const SUCCESSES_TO_RESOLVE = 2;
/** Older pings don't count, so a failure from before the worker was stopped isn't "in a row". */
const STREAK_WINDOW_MS = 10 * MINUTE_MS;

/** Stops a newly added webhook from announcing every past recovery. */
const RECOVERY_ALERT_WINDOW_MS = DAY_MS;

const CHECK_RESULTS_KEPT_DAYS = 30;
const EVENTS_KEPT_DAYS = 90;

export {
  CHECK_INTERVAL_MS,
  CHECK_RESULTS_KEPT_DAYS,
  CLEAN_UP_INTERVAL_MS,
  DAY_MS,
  EVENTS_KEPT_DAYS,
  FAILURES_TO_OPEN,
  JOB_TIMEOUT_MS,
  MINUTE_MS,
  MIN_CHECK_GAP_MS,
  RECOVERY_ALERT_WINDOW_MS,
  REQUEST_TIMEOUT_MS,
  RETRY_MS,
  SECOND_MS,
  STREAK_WINDOW_MS,
  SUCCESSES_TO_RESOLVE,
};
