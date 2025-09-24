import {
  generateApiKey,
  hashApiKeyPBKDF2,
  verifyApiKeyPBKDF2,
} from "../utils/apiKey.utils.js";
import "../database/index";
import prisma from "../database/index.js";
import dotenv from "dotenv";
import { v4 as uuidv4 } from "uuid";
import logger from "../utils/logger.js";
import { Prisma } from "@prisma/client";
import { maskSensitiveInObject } from "../routes/verify.backend.route.js";

dotenv.config();


async function generateApiKeyForTenant(tenantId: string, name: string) {
  try {
    logger.info(`Starting API key generation for tenant: ${tenantId}`);

    // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
    logger.info(`Tenant lookup result: ${tenant ? tenant.id : "not found"}`);

    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }

    // 2. Generate key components
    const env = process.env.ENVIRONMENTDEV;
    logger.info(`Environment: ${env}`);

    const apikey = generateApiKey({
      environment: env,
      clientSecret: tenant.clientSecretHash,
      byteLength: 48,
    });

    logger.info("API key generated (redacted)");

    const hashedKey = hashApiKeyPBKDF2(apikey);
    const apiKeyId = uuidv4();
    logger.info("Key components prepared");

    // 3. Create in database
    const result = await prisma.apiKey.create({
      data: {
        apiKeyId,
        name,
        tenantId: tenant.id,
        hashedKey: hashedKey.hash,
        salt: hashedKey.salt,
        status: "ACTIVE",
      },
    });

    logger.info(
      `Database create result: ${JSON.stringify(maskSensitiveInObject(result))}`
    );

    return {
      key: apikey, // 🔑 Só aqui devolvemos a key visível 1x
      name: result.name,
      apiKeyId,
      createdAt: result.createdAt,
    };
  } catch (error) {
    logger.error("FULL ERROR DETAILS", {
      error: error instanceof Error ? error.stack : error,
      prismaError:
        error instanceof Prisma.PrismaClientKnownRequestError
          ? { code: error.code, meta: error.meta }
          : null,
      tenantId,
      timestamp: new Date().toISOString(),
    });
    throw error;
  }
}

async function revokeApiKey(tenantId: string, apiKeyId: string): Promise<boolean> {
  const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
  logger.info(`Tenant lookup result: ${tenant ? tenant.id : "not found"}`);

  if (!tenant) throw new Error(`Tenant ${tenantId} not found`);

  const apiKey = await prisma.apiKey.findFirst({
    where: { tenantId: tenant.id, apiKeyId },
  });

  if (apiKey) {
    await prisma.apiKey.update({
      where: { apiKeyId },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    return true;
  } else {
    logger.info("APIKEY not found");
    return false;
  }
}

export async function listApiKeys(tenantId: string) {
  const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
  logger.info(`Tenant lookup result: ${tenant ? tenant.id : "not found"}`);

  if (!tenant) throw new Error(`Tenant ${tenantId} not found`);

  return prisma.apiKey.findMany({
    where: { tenantId: tenant.id },
    select: {
      name: true,
      apiKeyId: true,
      status: true,
      createdAt: true,
      revokedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function checkApiKey(tenantId: string, apiKeyId: string) {
  const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
  logger.info(`Tenant lookup result: ${tenant ? tenant.id : "not found"}`);

  if (!tenant) throw new Error(`Tenant ${tenantId} not found`);

  return prisma.apiKey.findFirst({
    where: { tenantId: tenant.id, apiKeyId },
  });
}

async function verifyApiKey(tenantId: string, apiKey: string): Promise<boolean> {
  const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
  logger.info(`Tenant lookup result: ${tenant ? tenant.id : "not found"}`);

  if (!tenant) throw new Error(`Tenant ${tenantId} not found`);

  const apiKeys = await prisma.apiKey.findMany({
    where: { tenantId: tenant.id, status: "ACTIVE" },
  });

  for (const apiKeyRecord of apiKeys) {
    const isValid = verifyApiKeyPBKDF2(
      apiKey,
      apiKeyRecord.hashedKey,
      apiKeyRecord.salt
    );
    if (isValid) return true;
  }
  return false;
}

export { generateApiKeyForTenant, revokeApiKey, verifyApiKey };
