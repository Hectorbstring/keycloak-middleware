import {
  generateApiKey,
  hashApiKeyPBKDF2,
  verifyApiKeyPBKDF2,
} from "../utils/apiKey.utils.js";
import { retrieveTenant } from "./tenant.service.js";
import "../database/index";
import prisma from '../database/index.js';
import dotenv from 'dotenv';
dotenv.config();


async function generateApiKeyForTenant(
  tenantId: string,
  environment: string
) {
  const tenant = await retrieveTenant(tenantId);
  if (!tenant || typeof tenant.clientSecretHash !== "string") {
  throw new Error("Invalid Tenant.");
}

  const apikey = generateApiKey({
    environment,
    clientSecret: tenant.clientSecretHash,
    byteLength: 48,
  });

  const hashedKey = hashApiKeyPBKDF2(apikey);

  const retrieved = await retrieveTenant(tenantId);

  // Save the API key to the database
  await prisma.apiKey.create({
    data: {
      key: apikey,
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
  console.log("cheguei");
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
export async function listApiKeys(tenantId: string) {
  const tenant = await retrieveTenant(tenantId);

  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenant.id,
    },
    select: {
      id: true,
      status: true,
      createdAt: true,
      revokedAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return apiKeys;
}

export async function checkApiKey(tenantId: string, apiKey: string) {
  const tenant = await retrieveTenant(tenantId);

  const apiKeyDetails = await prisma.apiKey.findFirst({
    where: {
      tenantId: tenant.tenantId,
      key: apiKey,
    },
    select: {
      key: true,
      id: true,
      status: true,
      createdAt: true,
      revokedAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
  return apiKeyDetails; // retorna um objeto ou null se não encontrar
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
