import {
  generateApiKey,
  hashApiKeyPBKDF2,
  verifyApiKeyPBKDF2,
} from "../utils/apiKey.utils";
import { retrieveTenant } from "./tenant.service";
import prisma from "../database";

async function generateApiKeyForTenant(
  tenantId: string,
  environment: string = "prod"
) {
  const tenant = await retrieveTenant(tenantId);

  const apikey = generateApiKey({
    environment,
    clientSecret: tenant.clientSecret,
    byteLength: 48,
  });

  const hashedKey = hashApiKeyPBKDF2(apikey);

  const retrieved = await retrieveTenant(tenantId);

  // Save the API key to the database
  await prisma.apiKey.create({
    data: {
      tenantId: retrieved.id,
      hashedKey: hashedKey.hash,
      salt: hashedKey.salt,
      status: "ACTIVE",
    },
  });

  return { apikey };
}

async function revokeApiKey(
  tenantId: string,
  apiKey: string
): Promise<boolean> {
  const tenant = await retrieveTenant(tenantId);

  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenant.id,
      status: "ACTIVE",
    },
  });

  if (apiKeys.length === 0) {
    return false; // No active API keys found for this tenant
  }

  for (const apiKeyRecord of apiKeys) {
    const isValid = verifyApiKeyPBKDF2(
      apiKey,
      apiKeyRecord.hashedKey,
      apiKeyRecord.salt
    );

    if (isValid) {
      // Revoke the API key in the database
      await prisma.apiKey.update({
        where: { id: apiKeyRecord.id },
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
        },
      });

      return true;
    }
  }

  return false; // No match found
}

async function verifyApiKey(
  tenantId: string,
  apiKey: string
): Promise<boolean> {
  const tenant = await retrieveTenant(tenantId);

  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenant.id,
      status: "ACTIVE",
    },
  });

  for (const apiKeyRecord of apiKeys) {
    const isValid = verifyApiKeyPBKDF2(
      apiKey,
      apiKeyRecord.hashedKey,
      apiKeyRecord.salt
    );
    if (isValid) {
      return true;
    }
  }

  return false;
}

export { generateApiKeyForTenant, revokeApiKey, verifyApiKey };
