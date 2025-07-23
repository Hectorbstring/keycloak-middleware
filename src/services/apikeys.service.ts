import {
  generateApiKey,
  hashApiKeyPBKDF2,
  verifyApiKeyPBKDF2,
} from "../utils/apiKey.utils.js";
import { retrieveTenant } from "./tenant.service.js";
import "../database/index";
import prisma from '../database/index.js';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from "uuid";
import { error } from "node:console";
import { NOTFOUND } from "node:dns";
dotenv.config();


async function generateApiKeyForTenant(
  tenantId: string,
  name: string
) {
  const tenant = await retrieveTenant(tenantId);
  if (!tenant || typeof tenant.clientSecretHash !== "string") {
    throw new Error("Invalid Tenant.");
  }

  const env = process.env.ENVIRONMENTDEV;

  const apikey = generateApiKey({
    environment: env,
    clientSecret: tenant.clientSecretHash,
    byteLength: 48,
  });

  const hashedKey = hashApiKeyPBKDF2(apikey);

  const apikeyId = uuidv4();
  const key = await prisma.apiKey.create({
    data: {
      apikeyId,
      key: apikey,
      name, // <-- salva o nome aqui
      tenantId: tenant.tenantId,
      hashedKey: hashedKey.hash,
      salt: hashedKey.salt,
      status: "ACTIVE",
    },
  });

  return { key };
}


async function revokeApiKey(
  tenantId: string,
  apikeyId: string
): Promise<boolean> {
  const tenant = await retrieveTenant(tenantId);

  const apiKey = await prisma.apiKey.findUnique({
    where: {
      tenantId: tenantId,
      status: "ACTIVE",
      apikeyId: apikeyId
    },
  });

  // if (apiKeys.length === 0) {
  //   return false; // No active API keys found for this tenant
  // }
  // // console.log("cheguei");
  // for (const apiKeyRecord of apiKeys) {
  //   const isValid = verifyApiKeyPBKDF2(
  //     apiKey,
  //     apiKeyRecord.hashedKey,
  //     apiKeyRecord.salt
  //   );

    if (apiKey) {
      // Revoke the API key in the database
      await prisma.apiKey.update({
        where: { apikeyId },
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
        },
      });

      return true;
    }
  // }
  // throw NOTFOUND;
  return false; // No match found
}
export async function listApiKeys(tenantId: string) {
  // const tenant = await retrieveTenant(tenantId);

  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenantId,
    },
    select: {
      // id: true,
      apikeyId: true,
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
  // const tenant = await retrieveTenant(tenantId);

  const apiKeyDetails = await prisma.apiKey.findFirst({
    where: {
      tenantId: tenantId,
      key: apiKey,
    }
  });
  return apiKeyDetails; // retorna um objeto ou null se não encontrar
}

async function verifyApiKey(
  tenantId: string,
  apiKey: string
): Promise<boolean> {
  // const tenant = await retrieveTenant(tenantId);

  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenantId,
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
