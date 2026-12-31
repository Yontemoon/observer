// Runs one job straight away, without waiting for its timer.
// Usage: pnpm --filter worker job <check-sites|clean-up>
import "./env.js";
import process from "node:process";
import { db } from "@repo/db/db";
import { jobs } from "./jobs/index.js";
import { runJob } from "./run-job.js";

const job = jobs.find(({ name }) => name === process.argv[2]);
if (!job) {
  const names = jobs.map(({ name }) => name).join("|");
  console.error(`Usage: pnpm --filter worker job <${names}>`);
  process.exit(1);
}

try {
  await runJob(job);
  console.log(`Finished ${job.name}`);
} finally {
  await db.$client.end();
}
