import { REQUEST_TIMEOUT_MS } from "./constants.js";
import { describeRequestError } from "./request-error.js";

async function sendDiscordMessage(webhookUrl: string, content: string) {
  let response: Response;
  try {
    const url = new URL(webhookUrl);
    // Without this, Discord doesn't report a message that it failed to save.
    url.searchParams.set("wait", "true");
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content,
        // So that a project called "@everyone" can't notify the whole server.
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    // The original error can contain the webhook URL, so it must not be logged.
    throw new Error(`Discord request failed: ${describeRequestError(error)}`);
  }
  await response.body?.cancel().catch(() => {});
  if (!response.ok) {
    throw new Error(`Discord refused the alert: HTTP ${response.status}`);
  }
}

export { sendDiscordMessage };
