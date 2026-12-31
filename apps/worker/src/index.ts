import "./env.js";
import process from "node:process";
import { db } from "@repo/db/db";
import { jobs } from "./jobs/index.js";
import { schedule } from "./schedule.js";

// Without a listener, losing an idle connection (such as when the database
// restarts) would crash the process. The pool reconnects by itself.
db.$client.on("error", (error) => {
  console.error("Lost a database connection:", error.message);
});

const schedules = jobs.map(schedule);
console.log(`Worker started: ${jobs.map((job) => job.name).join(", ")}`);

let stopping = false;

async function shutDown() {
  if (stopping) return;
  stopping = true;
  console.log("Stopping once the current jobs finish");
  await Promise.all(schedules.map((scheduled) => scheduled.stop()));
  await db.$client.end();
  process.exit(0);
}

process.on("SIGTERM", shutDown);
process.on("SIGINT", shutDown);
