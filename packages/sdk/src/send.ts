import { REQUEST_TIMEOUT_MS } from "./constants.js";

type SendResult =
  { status: "sent" } | { status: "retry" | "rejected"; reason: string };

type Send = (body: string) => Promise<SendResult>;

/** Throws if the url or key can't be used in a request. */
function createSend(url: string, key: string): Send {
  const endpoint = new URL("v1/events", url.endsWith("/") ? url : `${url}/`);
  const headers = new Headers({
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  });

  return async (body) => {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body,
        // Following a redirect would turn the POST into a GET.
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      // Read even when it isn't used, because that frees the connection.
      const text = await response.text();
      if (response.ok) return { status: "sent" };

      const temporary =
        response.status >= 500 || [408, 429].includes(response.status);
      return {
        status: temporary ? "retry" : "rejected",
        reason: `${response.status} ${text.slice(0, 500)}`.trim(),
      };
    } catch (error) {
      // fetch puts the useful part, such as ECONNREFUSED, in the cause.
      const cause = error instanceof Error ? error.cause : undefined;
      const reason = cause ? `${error} (${cause})` : String(error);
      return { status: "retry", reason };
    }
  };
}

export { createSend };
export type { Send };
