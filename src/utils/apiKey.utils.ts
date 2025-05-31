import crypto from "crypto";
import { hash as hashArgon2, verify as verifyArgon2 } from "argon2";

export function generateApiKey({
  environment,
  clientSecret,
  byteLength = 48,
}: {
  environment: string;
  clientSecret: string;
  byteLength: number;
}): string {
  const randomBytes = crypto.randomBytes(byteLength);

  const base64url = randomBytes
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const secretFingerprint = crypto
    .createHash("sha256")
    .update(clientSecret)
    .digest("hex")
    .substring(0, 8);

  return `sk-${environment}-${secretFingerprint}-${base64url}`;
}

export async function hashApiKeyArgon2(apiKey: string): Promise<string> {
  return await hashArgon2(apiKey, {
    timeCost: 3,
    memoryCost: 65536,
    parallelism: 4,
    hashLength: 32,
    type: 2,
  });
}

export async function verifyApiKeyArgon2(
  apiKey: string,
  storedHash: string
): Promise<boolean> {
  try {
    return await verifyArgon2(storedHash, apiKey);
  } catch {
    return false;
  }
}

export function hashApiKeyPBKDF2(
  apiKey: string,
  salt?: Buffer
): { hash: string; salt: string } {
  const iterations = 100000;
  const actualSalt = salt || crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(apiKey, actualSalt, iterations, 32, "sha256");

  return {
    hash: hash.toString("base64"),
    salt: actualSalt.toString("base64"),
  };
}

export function verifyApiKeyPBKDF2(
  apiKey: string,
  storedHash: string,
  storedSalt: string
): boolean {
  const iterations = 100000;
  const salt = Buffer.from(storedSalt, "base64");
  const hash = crypto.pbkdf2Sync(apiKey, salt, iterations, 32, "sha256");
  const stored = Buffer.from(storedHash, "base64");
  return crypto.timingSafeEqual(hash, stored);
}
