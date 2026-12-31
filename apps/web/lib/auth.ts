import { headers } from "next/headers";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@repo/db/db";
import * as schema from "@repo/db/schema";

export async function hasOwner() {
  return (await db.$count(schema.users)) > 0;
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
    // Saves the user and their password together, or neither.
    transaction: true,
  }),
  emailAndPassword: { enabled: true },
  databaseHooks: {
    user: {
      create: {
        // The observer has one user, so sign-up closes after the first account.
        before: async () => {
          if (await hasOwner()) {
            throw new APIError("FORBIDDEN", { message: "Sign-up is closed." });
          }
        },
      },
    },
  },
});

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
