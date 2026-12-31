import { CHECK_INTERVAL_MS, CLEAN_UP_INTERVAL_MS } from "../constants.js";
import { checkSites } from "./check-sites.js";
import { cleanUp } from "./clean-up.js";
import { sendAlerts } from "./send-alerts.js";

type Job = { name: string; intervalMs: number; run: () => Promise<void> };

const jobs: Job[] = [
  {
    name: "check-sites",
    intervalMs: CHECK_INTERVAL_MS,
    run: async () => {
      try {
        await checkSites();
      } finally {
        // One site that can't be saved shouldn't hold back the others' alerts.
        await sendAlerts();
      }
    },
  },
  { name: "clean-up", intervalMs: CLEAN_UP_INTERVAL_MS, run: cleanUp },
];

export { jobs };
export type { Job };
