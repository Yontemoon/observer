import { REQUEST_TIMEOUT_MS, SECOND_MS } from "./constants.js";

/**
 * fetch reports every network failure as "fetch failed" and keeps the reason in
 * `cause`. The code comes first because some messages contain the whole URL,
 * which is a secret when it is the Discord webhook.
 */
function describeRequestError(error: unknown) {
  if (!(error instanceof Error)) return "Request failed";
  if (error.name === "TimeoutError") {
    return `Timed out after ${REQUEST_TIMEOUT_MS / SECOND_MS} seconds`;
  }
  const cause = error.cause as { code?: string; message?: string } | undefined;
  return (cause?.code || cause?.message || error.name).slice(0, 200);
}

export { describeRequestError };
