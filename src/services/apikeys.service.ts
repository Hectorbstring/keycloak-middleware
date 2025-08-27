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
import { date } from "zod/v4";
import logger from "../utils/logger.js";
import { Prisma } from "@prisma/client";
dotenv.config();


async function generateApiKeyForTenant(tenantId: string, name: string) {
  try {
    console.log('Starting API key generation for tenant:', tenantId);
    
    // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);

    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    // if (!tenant.clientSecretHash) {
    //   throw new Error('Tenant client secret is missing');
    // }

    // 2. Generate key components
    const env = process.env.ENVIRONMENTDEV;
    console.log('Environment:', env);
    
    const apikey = generateApiKey({
      environment: env,
      clientSecret: tenant.clientSecretHash,
      byteLength: 48,
    });
    console.log('API key generated (redacted)');

    const hashedKey = hashApiKeyPBKDF2(apikey);
    const apiKeyId = uuidv4();
    console.log('Key components prepared');

    // 3. Create in database
    const result = await prisma.apiKey.create({
      data: {
        apiKeyId,
        key: apikey,
        name,
        tenantId: tenant.id,
        hashedKey: hashedKey.hash,
        salt: hashedKey.salt,
        status: "ACTIVE"
      },
    
    });
    console.log('Database create result:', result);

    return { 
      key: result.key,
      name: result.name,
      apiKeyId,
      createdAt: result.createdAt
    };

  } catch (error) {
    console.error('FULL ERROR DETAILS:', {
      error: error instanceof Error ? error.stack : error,
      prismaError: error instanceof Prisma.PrismaClientKnownRequestError ? {
        code: error.code,
        meta: error.meta
      } : null,
      tenantId,
      timestamp: new Date().toISOString()
    });
    throw error;
  }
}
async function revokeApiKey(
  tenantId: string,
  apiKeyId: string
): Promise<boolean> {
  // const tenant = await retrieveTenant(tenantId);

  // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    // if (!tenant.clientSecretHash) {
    //   throw new Error('Tenant client secret is missing');
    // }
  const apiKey = await prisma.apiKey.findFirst({
    where: {
      tenantId:tenant.id,
      // status: "ACTIVE",
      apiKeyId,
    },
  });

    if (apiKey) {
      // Revoke the API key in the database
      await prisma.apiKey.update({
        where: { apiKeyId},
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
        },
      });

      return true;
    }
    else{
      logger.info("APIKEY not found");
      return false;
    }
  // }
  // throw NOTFOUND;
   // No match found
}
export async function listApiKeys(tenantId: string) {
  // const tenant = await retrieveTenant(tenantId);
// 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    // if (!tenant.clientSecretHash) {
    //   throw new Error('Tenant client secret is missing');
    // }
  const apiKeys = await prisma.apiKey.findMany({
    where: {
      tenantId: tenant.id,
    },
    select: {
       name: true,
      apiKeyId: true,
      status: true,
      createdAt: true,
      revokedAt: true
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return apiKeys;
}

export async function checkApiKey(tenantId: string, apiKeyId: string) {
  // const tenant = await retrieveTenant(tenantId);
// 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    // if (!tenant.clientSecretHash) {
    //   throw new Error('Tenant client secret is missing');
    // }
  const apiKeyDetails = await prisma.apiKey.findFirst({
    where: {
      tenantId: tenant.id,
      apiKeyId,
    }
  });
  return apiKeyDetails; // retorna um objeto ou null se não encontrar
}

async function verifyApiKey(
  tenantId: string,
  apiKey: string
): Promise<boolean> {
  // const tenant = await retrieveTenant(tenantId);
// 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    // if (!tenant.clientSecretHash) {
    //   throw new Error('Tenant client secret is missing');
    // }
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
