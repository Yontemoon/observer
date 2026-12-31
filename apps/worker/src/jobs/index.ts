import { CHECK_INTERVAL_MS, CLEAN_UP_INTERVAL_MS } from "../constants.js";
import { checkSites } from "./check-sites.js";
import { cleanUp } from "./clean-up.js";

type Job = { name: string; intervalMs: number; run: () => Promise<void> };

const jobs: Job[] = [
  { name: "check-sites", intervalMs: CHECK_INTERVAL_MS, run: checkSites },
  { name: "clean-up", intervalMs: CLEAN_UP_INTERVAL_MS, run: cleanUp },
];

export { jobs };
export type { Job };
