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

// Mask helpers
export function maskSecret(value: string, start = 4, end = 4): string {
  if (typeof value !== "string") return value;
  if (value.length <= start + end) {
    return value.slice(0, 1) + "..." + value.slice(-1);
  }
  return value.slice(0, start) + "..." + value.slice(-end);
}

type MaskableObject = Record<string, unknown>;
export function maskSensitiveInObject<T extends MaskableObject>(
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

    logger.info({
      msg: "Incoming /verify/auth request",
      hasAuthHeader: !!authHeader,
      hasApiKey: !!apiKey,
      hasTenantId: !!tenantIdentifier,
      apiKey: apiKey ? maskSecret(apiKey) : undefined,
      tenantId: tenantIdentifier ? maskSecret(tenantIdentifier) : undefined,
    });

    // Case 1: JWT
    if (authHeader) {
      try {
        const token = authHeader.split(" ")[1];
        if (!token) {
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
              if (err) reject(new Error("Invalid token"));
              else resolve(decoded);
            }
          );
        });

        const { email, tenantId } = decoded;

        logger.debug({
          msg: "Decoded JWT",
          email: email ? maskSecret(email, 2, 2) : undefined,
          tenantId: tenantId ? maskSecret(tenantId) : undefined,
        });

        if (!email || !tenantId) {
          return reply.status(401).send({ valid: false, error: "Invalid JWT payload" });
        }

        const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
        logger.info({
          msg: "Tenant lookup result",
          tenantFound: !!tenant,
          tenantId: tenant ? maskSecret(tenant.id) : undefined,
        });

        if (!tenant) {
          return reply.status(404).send({ valid: false, error: `Tenant ${tenantId} not found` });
        }

        const user = await prisma.user.findUnique({
          where: { email, tenantId: tenant.id },
        });

        if (!user) {
          return reply
            .status(401)
            .send({ valid: false, error: "User not found" });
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
        const tenant = await prisma.tenant.findUnique({ where: { id: tenantIdentifier } });
        logger.info({
          msg: "Tenant lookup result",
          tenantFound: !!tenant,
          tenantId: tenant ? maskSecret(tenant.id) : undefined,
        });

        if (!tenant) {
          return reply.status(404).send({ valid: false, error: `Tenant ${tenantIdentifier} not found` });
        }

        const apiKeyEntries = await prisma.apiKey.findMany({
          where: { tenantId: tenant.id },
        });

        if (!apiKeyEntries || apiKeyEntries.length === 0) {
          return reply.status(401).send({ valid: false, error: "API key not found" });
        }

        const matchingKey = apiKeyEntries.find(entry =>
          verifyApiKeyPBKDF2(apiKey, entry.hashedKey, entry.salt)
        );

        if (!matchingKey) {
          return reply.status(401).send({ valid: false, error: "Invalid API key" });
        }

        if (matchingKey.status !== "ACTIVE") {
          return reply.status(401).send({ valid: false, error: "API key not active" });
        }

        return reply.status(200).send({ valid: true });
      } catch (err: any) {
        logger.error({ msg: "API key verification failed", error: err.message });
        return reply.status(500).send({ valid: false, error: "Internal server error" });
      }
    }

    return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
  });

  // tenantProducts route unchanged except for tenant lookup
  fastify.post("/verify/tenantProducts", async (request, reply) => {
    const { tenantId, required_products } = request.body;

    if (!Array.isArray(required_products)) {
      return reply.status(400).send({
        status: "error",
        code: "INVALID_INPUT",
        message: "required_products must be an array",
      });
    }

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      return reply.status(404).send({
        status: "error",
        code: "TENANT_NOT_FOUND",
        message: "The specified tenant does not exist",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { name: { in: required_products } },
        select: { id: true, name: true },
      });

      const existingNames = products.map((p) => p.name);
      const missingProducts = required_products.filter((n) => !existingNames.includes(n));

      const tenantProducts = await tx.tenantProduct.findMany({
        where: {
          tenantId: tenant.id,
          productId: { in: products.map((p) => p.id) },
          enabled: true,
        },
        select: { productId: true },
      });

      const verifiedIds = new Set(tenantProducts.map((tp) => tp.productId));
      const verifiedProducts = products.filter((p) => verifiedIds.has(p.id)).map((p) => p.name);
      const unverifiedProducts = products.filter((p) => !verifiedIds.has(p.id)).map((p) => p.name);

      return { missingProducts, verifiedProducts, unverifiedProducts };
    });

    return reply.send({
      status: "success",
      data: {
        tenantId,
        hasAllProducts:
          result.missingProducts.length === 0 && result.unverifiedProducts.length === 0,
        missingProducts: result.missingProducts,
        unverifiedProducts: result.unverifiedProducts,
        verifiedProducts: result.verifiedProducts,
        timestamp: new Date().toISOString(),
      },
    });
  });
}

export async function verify(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers["authorization"];
  const apiKey = request.headers["apikey"];
  const tenantIdentifier = request.headers["tenantid"]; // keep lowercase

  // JWT
  if (authHeader) {
    try {
      const token = authHeader.split(" ")[1];
      if (!token) return reply.status(401).send({ valid: false, error: "Token missing" });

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
            if (err) reject(err);
            else resolve(decoded);
          }
        );
      });

      const { email, tenantId } = decoded;
      const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) return reply.status(404).send({ valid: false, error: "Tenant not found" });

      const user = await prisma.user.findUnique({
        where: { email, tenantId: tenant.id },
      });
      if (!user) return reply.status(401).send({ valid: false, error: "User not found" });

      return reply.send({ valid: true, user });
    } catch (err: any) {
      return reply.status(401).send({ valid: false, error: err.message });
    }
  }

  // API Key
  if (apiKey && tenantIdentifier) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantIdentifier } });
    if (!tenant) return reply.status(404).send({ valid: false, error: "Tenant not found" });

    const apiKeyEntries = await prisma.apiKey.findMany({
      where: { tenantId: tenant.id, status: "ACTIVE" },
    });

    const matchingKey = apiKeyEntries.find((entry) =>
      verifyApiKeyPBKDF2(apiKey, entry.hashedKey, entry.salt)
    );

    if (!matchingKey) return reply.status(401).send({ valid: false, error: "Invalid API key" });
    return { valid: true };
  }

  return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
}
