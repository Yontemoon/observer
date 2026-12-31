import { createHash, randomBytes } from "node:crypto";
import { KEY_PREFIX_LENGTH } from "./constants.js";

/** A fast hash is enough here because keys are long and random, unlike passwords. */
export function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

/** The key itself is never stored, so show it to the user right away. */
export function generateKey() {
  const key = `obs_${randomBytes(32).toString("base64url")}`;
  return {
    key,
    prefix: key.slice(0, KEY_PREFIX_LENGTH),
    keyHash: hashKey(key),
  };
}
