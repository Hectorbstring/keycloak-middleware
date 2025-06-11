// src/utils/secrets.ts

import crypto from "crypto";
import bcrypt from "bcrypt";

export async function generateHashedClientSecret() {
  const secret = crypto.randomBytes(32).toString("hex");
  const hashedSecret = await bcrypt.hash(secret, 10);
  return { secret, hashedSecret };
}
