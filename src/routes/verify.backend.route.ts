import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import prisma from "../database/index.js";
import logger from "../utils/logger.js";
import { Prisma } from "@prisma/client";
import { verifyApiKeyPBKDF2 } from "../utils/apiKey.utils.js";

const client = jwksClient({
  jwksUri: "https://auth.verify-idx.com/realms/verifyidx/protocol/openid-connect/certs",
});

function getKey(header: any, callback: any) {
  client.getSigningKey(header.kid, function (err, key) {
    const signingKey = key?.getPublicKey();
    callback(null, signingKey);
  });
}

// Helper to mask secrets: keep start and end characters, mask the middle
// Mask a secret string, keeping the first `start` and last `end` characters visible
export function maskSecret(value: string, start = 4, end = 4): string {
  if (typeof value !== "string") return value;
  if (value.length <= start + end) {
    return value.slice(0, 1) + "..." + value.slice(-1);
  }
  return value.slice(0, start) + "..." + value.slice(-end);
}

type MaskableObject = Record<string, unknown>;

/**
 * Mask sensitive string fields inside a shallow object
 */
export function maskSensitiveInObject<
  T extends MaskableObject
>(
  obj: T,
  keys: string[] = [
    "apiKey",
    "token",
    "tenantId",
    "tenantid",
    "tenantIdentifier",
    "email",
    "clientSecret",
    "clientSecretHash",
    "hashedKey",
    "salt",
  ]
): T {
  if (!obj || typeof obj !== "object") return obj;

  // cast para permitir escrita nos campos
  const result: Record<string, unknown> = { ...obj };

  for (const k of keys) {
    if (k in result && typeof result[k] === "string") {
      result[k] = maskSecret(result[k] as string);
    }
  }

  return result as T;
}


export async function verifyRoutes(fastify: FastifyInstance) {
  fastify.post("/verify/auth", async (request, reply) => {
  const authHeader = request.headers["authorization"];
  const apiKey = request.headers["apikey"];
  const tenantIdentifier = request.headers["tenantid"];

  // Log presence and masked values for sensitive headers
  logger.info({
    msg: "Incoming /verify/auth request",
    hasAuthHeader: !!authHeader,
    hasApiKey: !!apiKey,
    hasTenantId: !!tenantIdentifier,
    apiKey: apiKey ? maskSecret(apiKey) : undefined,
    tenantId: tenantIdentifier ? maskSecret(tenantIdentifier) : undefined
  });

  // Case 1: JWT
  if (authHeader) {
    try {
      const token = authHeader.split(" ")[1];
      if (!token) {
        logger.warn("JWT token missing in Authorization header");
        return reply.status(401).send({ valid: false, error: "Token missing" });
      }

      const decoded: any = await new Promise((resolve, reject) => {
        jwt.verify(
          token,
          getKey,
          {
            algorithms: ["RS256"],
            issuer: "https://auth.verify-idx.com/realms/verifyidx",
            audience: "account",
          },
          (err, decoded) => {
            if (err) {
              reject(new Error("Invalid token"));
            } else {
              resolve(decoded);
            }
          }
        );
      });

      const { email, tenantId } = decoded;

      // Masked debug for decoded JWT
      logger.debug({ msg: 'Decoded JWT', email: email ? maskSecret(email, 2, 2) : undefined, tenantId: tenantId ? maskSecret(tenantId) : undefined });

      if (!email || !tenantId) {
        logger.warn("JWT payload invalid or missing required fields");
        return reply.status(401).send({ valid: false, error: "Invalid JWT payload" });
      }

      const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
      logger.info({ msg: "Tenant lookup result", tenantFound: !!tenant, tenantId: tenant ? maskSecret(tenant.tenantId) : undefined });

      if (!tenant) {
        return reply.status(404).send({ valid: false, error: `Tenant ${tenantId} not found` });
      }

      const user = await prisma.user.findUnique({
        where: { email, tenantId:tenant.tenantId },
      });

      if (!user) {
        logger.warn(`User ${maskSecret(email, 2, 2)} not found for tenant ${maskSecret(tenantId)}`);
        return reply.status(401).send({ valid: false, error: "User not found" });
      }

      return reply.status(200).send({ valid: true, user });
    } catch (err: any) {
      logger.error({ msg: "JWT verification failed", error: err.message });
      return reply.status(401).send({ valid: false, error: err.message || "Invalid JWT" });
    }
  }
  // Case 2: API Key + Tenant ID
  if (apiKey && tenantIdentifier) {
    try {
      const tenant = await prisma.tenant.findFirst({ where: { tenantId: tenantIdentifier } });
      logger.info({ msg: "Tenant lookup result", tenantFound: !!tenant, tenantId: tenant ? maskSecret(tenant.tenantId) : undefined });

      if (!tenant) {
        return reply.status(404).send({ valid: false, error: `Tenant ${tenantIdentifier} not found` });
      }
const apiKeyEntries = await prisma.apiKey.findMany({
  where: { tenantId: tenant.id }
});

if (!apiKeyEntries || apiKeyEntries.length === 0) {
  logger.warn(`No API keys found for tenant ${maskSecret(tenantIdentifier)}`);
  return reply.status(401).send({ valid: false, error: "API key not found" });
}

// Try to find a matching API key
const matchingKey = apiKeyEntries.find(entry =>
  verifyApiKeyPBKDF2(apiKey, entry.hashedKey, entry.salt)
);

if (!matchingKey) {
  logger.warn(`Invalid API key for tenant ${maskSecret(tenantIdentifier)}`);
  return reply.status(401).send({ valid: false, error: "Invalid API key" });
}

if (matchingKey.status !== "ACTIVE") {
  logger.warn(`API key for tenant ${maskSecret(tenantIdentifier)} is ${matchingKey.status}`);
  return reply.status(401).send({ valid: false, error: "API key not active" });
}

      return reply.status(200).send({ valid: true });
    } catch (err: any) {
      logger.error({ msg: "API key verification failed", error: err.message });
      return reply.status(500).send({ valid: false, error: "Internal server error" });
    }
  }

  // No auth provided
  logger.warn("No authentication headers provided");
  return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
});

fastify.post("/verify/tenantProducts", async (request, reply) => {
  const { tenantId, required_products } = request.body;
  
  // Start debug log (mask sensitive body fields)
  request.log.debug({ tenantId: tenantId ? maskSecret(tenantId) : undefined, required_products }, 'Verification started');

  try {
    // 1. Validate input more thoroughly
    if (!Array.isArray(required_products)) {
      request.log.warn('Invalid required_products format');
      return reply.status(400).send({
        status: 'error',
        code: 'INVALID_INPUT',
        message: 'required_products must be an array',
        received: typeof required_products
      });
    }

    // 2. Verify tenant with error tracking
    let tenant;
    try {
      tenant = await prisma.tenant.findFirst({
        where: {tenantId },
      });
    } catch (dbError) {
      request.log.error({ error: dbError }, 'Tenant lookup failed');
      throw new Error('Database operation failed during tenant verification');
    }

    if (!tenant) {
      request.log.warn(`Tenant ${maskSecret(tenantId)} not found`);
      return reply.status(404).send({
        status: 'error',
        code: 'TENANT_NOT_FOUND',
        message: 'The specified tenant does not exist',
        tenantId: maskSecret(tenantId)
      });
    }

    // 4. Product verification with transaction
    const result = await prisma.$transaction(async (tx) => {
      // Get all products that match names
      const products = await tx.product.findMany({
        where: { name: { in: required_products } },
        select: { id: true, name: true}
      });

      // Check which required products exist
      const existingNames = products.map(p => p.name);
      const missingProducts = required_products.filter(
        name => !existingNames.includes(name)
      );

      // Get tenant's active product relationships
      const tenantProducts = await tx.tenantProduct.findMany({
        where: {
          tenantId: tenant.id,
          productId: { in: products.map(p => p.id) },
          enabled: true
        },
        select: { productId: true }
      });

      // Determine verification status
      const verifiedProductIds = new Set(tenantProducts.map(tp => tp.productId));
      const verifiedProducts = products
        .filter(p => verifiedProductIds.has(p.id))
        .map(p => p.name);
      const unverifiedProducts = products
        .filter(p => !verifiedProductIds.has(p.id))
        .map(p => p.name);

      return {
        missingProducts,
        verifiedProducts,
        unverifiedProducts
      };
    });

    // 5. Successful response
    request.log.debug('Verification completed successfully');
    return reply.send({
      status: 'success',
      data: {
        tenantId,
        hasAllProducts: result.missingProducts.length === 0 && 
                        result.unverifiedProducts.length === 0,
        missingProducts: result.missingProducts,
        unverifiedProducts: result.unverifiedProducts,
        verifiedProducts: result.verifiedProducts,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    // Enhanced error logging (mask body before logging)
    request.log.error({
      error: error.message,
      stack: error.stack,
      body: maskSensitiveInObject(request.body),
      params: request.params
    }, 'Verification failed');

    // Handle known error types
    if (error.message.includes('Database operation failed')) {
      return reply.status(503).send({
        status: 'error',
        code: 'DATABASE_UNAVAILABLE',
        message: 'Service temporarily unavailable'
      });
    }

    // Default error response
    return reply.status(500).send({
      status: 'error',
      code: 'VERIFICATION_FAILED',
      message: 'Product verification process failed',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message,
        stack: error.stack
      })
    });
  }
});
}

export async function verify(request: FastifyRequest, reply: FastifyReply){
  const authHeader = request.headers["authorization"];
    const apiKey = request.headers["apikey"];
    const tenantIdentifier = request.headers["tenantId"];

    // Caso 1: JWT
    if (authHeader) {
      try {
        const token = authHeader.split(" ")[1];

        if (!token) {
          return reply.status(401).send({ valid: false, error: "Token ausente" });
        }

        const decoded: any = await new Promise((resolve, reject) => {
  jwt.verify(
    token,
    getKey,
    {
      algorithms: ["RS256"],
      issuer: "https://auth.verify-idx.com/realms/verifyidx",
      audience: "account",
    },
    (err, decoded) => {
      if (err) {
        return reply.status(401).send({ valid: false, error: " Erro ao verificar token" });
        reject(err);
      } else {
        resolve(decoded);
      }
    }
  );
});

        // Use masked debug instead of console.log
        logger.debug({ msg: 'Decoded JWT (verify)', decoded: maskSensitiveInObject(decoded, ['email','tenantId']) });
        const { email, tenantId } = decoded;

        if (!email || !tenantId) {
          return reply.status(401).send({ valid: false, error: "Payload inválido no JWT" });
        }
        // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    logger.debug('Tenant lookup result', { tenant: tenant ? { id: maskSecret(tenant.id), tenantId: maskSecret(tenant.tenantId) } : null });
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }

        const user = await prisma.user.findUnique({
          where: {
            email,
            tenantId:tenant.id,
          },
        });

        if (!user) {
          return reply.status(401).send({ valid: false, error: "Usuário não encontrado" });
        }

        return reply.send({ valid: true, user });

      } catch (err) {
        logger.info("Falha na verificação do JWT:", err);
        return reply.status(401).send({ valid: false, error: "JWT inválido" });
      }
    }


    // Caso 2: API Key + tenantId
    if (apiKey && tenantIdentifier) {
      // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId: tenantIdentifier }
    });
    logger.debug('Tenant lookup result', { tenant: tenant ? { id: maskSecret(tenant.id), tenantId: maskSecret(tenant.tenantId) } : null });
      if (!tenant) {
      throw new Error(`Tenant ${tenantIdentifier} not found`);
    }
      try {
        const apiKeyEntry = await prisma.apiKey.findFirst({
          where: {
            key: apiKey,
            status: "ACTIVE", // ou outro valor que você usa para status válido
            tenantId: tenant.id
          },
        });

        if (!apiKeyEntry) {
          logger.warn(`No apikey entry for tenant ${maskSecret(tenantIdentifier)}`);
          return reply.status(401).send({ valid: false, error: "No apikey entry" });
        }

        return { valid: true };
      } catch (err) {
        logger.error({ msg: "API Key check failed", error: err.message });
        return reply.status(500).send({ valid: false, error: "Internal error during API Key validation" });
      }
    }

    // Nenhuma das duas opções presentes (não deveria acontecer, já validado antes)
    return reply.status(400).send({ valid: false, error: "Missing authentication headers" });       
  }
