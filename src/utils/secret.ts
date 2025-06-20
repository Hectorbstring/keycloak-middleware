// src/utils/secrets.ts
import crypto from "crypto";
import bcrypt from "bcryptjs";

export async function genClientSecret() {
  const secret = crypto.randomBytes(32).toString("hex");
  const hash = await bcrypt.hash(secret, 10);
  return { secret, hash };
}

