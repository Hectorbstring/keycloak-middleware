import { FastifyInstance } from "fastify";
import { createTenant, retrieveTenant } from "../services/tenant.service.js";
import { authMiddleware, authDevMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "../middleware/authorizeAdmin.js";
import { emailRegex, phoneRegex, domainRegex, validateCountry } from "../utils/validators.js";
import { genClientSecret } from "../utils/secret.js";
import { generateApiKeyForTenant, listApiKeys, revokeApiKey, checkApiKey } from "../services/apikeys.service.js";
import dotenv from "dotenv";
import prisma from '../database/index.js';
import logger from "../utils/logger.js";
import { maskSensitiveInObject } from "./verify.backend.route.js";

dotenv.config();

export default async function tenantRoutes(app: FastifyInstance) {
  app.post("/tenants", 
    { preHandler: [authDevMiddleware, authorizeAdmin] },
    async (req, reply) => {
      const { shortName, legalName, domain, email, contact, country, taxID, thirdPartyReference, required_products } = req.body;

      // Validações
      if (!emailRegex.test(email)) return reply.code(400).send({ error: "Invalid email" });
      if (!phoneRegex.test(contact)) return reply.code(400).send({ error: "Invalid contact" });
      if (!domainRegex.test(domain)) return reply.code(400).send({ error: "Invalid domain" });
      if (!validateCountry(country)) return reply.code(400).send({ error: "Invalid country" });

      const user = req.user;

      const { secret, hash } = await genClientSecret();

      const { saveTenant, tenantId } = await createTenant({
        shortName,
        legalName,
        domain,
        email,
        contact,
        country,
        taxID,
        clientSecretHash: hash,
        createdBy: "Tembe",
        thirdPartyReference,
        required_products,
      });

      if (!saveTenant) {
        return reply.status(500).send({
          status: 'error',
          code: 'CREATION_FAILED',
          message: 'Couldnt create Tenant',
          ...(process.env.NODE_ENV === 'development' && {
            details: "Tenant creation failed"
          })
        });
      }

      try {
        const tenant = await prisma.tenant.findFirst({ where: { tenantId } });
        if (!tenant) {
          return reply.status(404).send({
            status: 'error',
            code: 'TENANT_NOT_FOUND',
            message: 'Tenant not found'
          });
        }

        const products = await prisma.product.findMany({
          where: { name: { in: required_products } },
          select: { id: true, name: true }
        });

        const missingProducts = required_products.filter(
          name => !products.some(p => p.name === name)
        );

        if (missingProducts.length > 0) {
          return reply.status(400).send({
            status: 'error',
            code: 'PRODUCTS_NOT_FOUND',
            message: 'Some products do not exist',
            missingProducts
          });
        }

        const result = await prisma.$transaction(async (tx) => {
          await tx.tenantProduct.deleteMany({
            where: {
              tenantId: tenant.id,
              productId: { in: products.map(p => p.id) }
            }
          });

          const created = await tx.tenantProduct.createMany({
            data: products.map(product => ({
              tenantId: tenant.id,
              productId: product.id,
              enabled: true
            }))
          });

          return created.count;
        });

        return reply.status(201).send({
          status: 'success',
          data: {
            tenant: saveTenant,
            clientSecret: secret,
            tenantId,
            updatedCount: result,
            products: products.map(p => p.name)
          }
        });

      } catch (error) {
        logger.error(maskSensitiveInObject({
          error: error instanceof Error ? error.message : "Unknown error",
          stack: error instanceof Error ? error.stack : undefined,
          params: req.params,
          body: req.body
        }));

        return reply.status(500).send({
          status: 'error',
          code: 'UPDATE_FAILED',
          message: 'Failed to update tenant products',
          ...(process.env.NODE_ENV === 'development' && {
            details: error instanceof Error ? error.message : undefined
          })
        });
      }
  });

  // Criar nova API Key para um tenant
  app.post("/tenants/:tenantId/apikeys",
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
      const { tenantId } = req.params as { tenantId: string };
      const { name } = req.body as { name: string };

      if (!name?.trim()) return reply.status(400).send({ error: "API key name is required" });
      if (!tenantId?.trim()) return reply.status(400).send({ error: "Tenant ID is required" });

      try {
        logger.info(maskSensitiveInObject({
          msg: `Generating API key`,
          action: "api_key_generation",
          tenantId,
          keyName: name
        }));

        const apiKey = await generateApiKeyForTenant(tenantId, name);

        logger.info(maskSensitiveInObject({
          msg: `Successfully generated API key`,
          action: "api_key_created",
          tenantId,
          keyId: apiKey.apiKeyId
        }));

        return reply.status(201).send({ success: true, apiKey });
      } catch (err) {
        logger.error(maskSensitiveInObject({
          msg: "API key generation failed",
          error: err instanceof Error ? err.message : "Unknown error",
          stack: err instanceof Error ? err.stack : undefined,
          tenantId,
          keyName: name
        }));

        const statusCode = err.message.includes("not found") ? 404 : 500;
        const userMessage = statusCode === 404 ? "Tenant not found" : "Failed to generate API key";

        return reply.status(statusCode).send({
          error: userMessage,
          ...(process.env.NODE_ENV === 'development' && {
            details: err instanceof Error ? err.message : undefined
          })
        });
      }
  });

  // Listar todas as API Keys de um tenant
  app.get("/tenants/:tenantId/apikeys",
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
      const { tenantId } = req.params as { tenantId: string };
      const keys = await listApiKeys(tenantId);
      reply.send(keys);
  });

  // Checkar API key
  app.get("/tenants/:tenantId/apikeys/:apiKeyId/check",
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
      const { tenantId, apiKeyId } = req.params as { tenantId: string; apiKeyId: string };
      const keys = await checkApiKey(tenantId, apiKeyId);

      if (!keys) return reply.code(404).send({ error: "API Key not found" });
      reply.send(keys);
  });

  // Revogar uma API Key
  app.delete("/tenants/:tenantId/apikeys/:apiKeyId/revoke",
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
      const { tenantId, apiKeyId } = req.params as { tenantId: string; apiKeyId: string };
      const revoked = await revokeApiKey(tenantId, apiKeyId);
      reply.send(revoked);
  });
}
