import { FastifyInstance } from "fastify";
import { createTenant, retrieveTenant } from "../services/tenant.service.js";
import { authMiddleware, authDevMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "../middleware/authorizeAdmin.js";
import { emailRegex, phoneRegex, domainRegex, validateCountry } from "../utils/validators.js";
import { genClientSecret } from "../utils/secret.js";
import { generateApiKeyForTenant, listApiKeys, revokeApiKey, checkApiKey } from "../services/apikeys.service.js";
import { normalizeUserData } from "../utils/auth.js";
import dotenv from "dotenv";
import { request } from "http";
import logger from "../utils/logger.js";
dotenv.config();
import prisma from '../database/index.js';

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
    console.log(req.user);
  // Pega o usuário do middleware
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
    createdBy: "Tembe", //  associa o tenant ao criador (usuário logado)
    thirdPartyReference,
    required_products,
  });
  if (!saveTenant){
    return reply.status(500).send({
      status: 'error',
      code: 'CREATION_FAILED',
      message: 'Couldnt create Tenant',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });

  }
  try {
    // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });

    if (!tenant) {
      return reply.status(404).send({
        status: 'error',
        code: 'TENANT_NOT_FOUND',
        message: 'Tenant not found'
      });
    }

    // 2. Get existing products
    const products = await prisma.product.findMany({
      where: { name: { in: required_products } },
      select: { id: true, name: true }
    });

    // 3. Check for missing products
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

    // 4. Update relationships without composite key
    const result = await prisma.$transaction(async (tx) => {
      // Delete existing relationships for these products
      await tx.tenantProduct.deleteMany({
        where: {
          tenantId: tenant.id,
          productId: { in: products.map(p => p.id) }
        }
      });

      // Create new relationships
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
      data: {tenant: saveTenant, clientSecret: secret,
        tenantId,
        updatedCount: result,
        products: products.map(p => p.name)
      }
    });

  } catch (error) {
    request.log.error({
      error: error.message,
      stack: error.stack,
      params: request.params,
      body: request.body
    });

    return reply.status(500).send({
      status: 'error',
      code: 'UPDATE_FAILED',
      message: 'Failed to update tenant products',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }

  // return reply.status(201).send({ tenant: saveTenant, clientSecret: secret, tenantId });
});

// app.post("/tenants/:tenantId/products", async (request, reply) => {
//   const { tenantId } = request.params;
//   const { required_products } = request.body;

  
// });
app.put("/tenants/:tenantId", 
  { preHandler: [authDevMiddleware, authorizeAdmin] }, 
  async (req, reply) => {
    const { tenantId } = req.params;
    const { shortName, legalName, domain, email, contact, country, taxID, thirdPartyReference, required_products } = req.body;

    try {
      // 1. Validate tenant existence
      const tenant = await prisma.tenant.findUnique({
        where: { tenantId }
      });

      if (!tenant) {
        return reply.status(404).send({
          status: 'error',
          code: 'TENANT_NOT_FOUND',
          message: 'Tenant not found'
        });
      }

      // 2. Validate fields if provided (partial update)
      if (email && !emailRegex.test(email)) {
        return reply.code(400).send({ error: "Invalid email" });
      }
      if (contact && !phoneRegex.test(contact)) {
        return reply.code(400).send({ error: "Invalid contact" });
      }
      if (domain && !domainRegex.test(domain)) {
        return reply.code(400).send({ error: "Invalid domain" });
      }
      if (country && !validateCountry(country)) {
        return reply.code(400).send({ error: "Invalid country" });
      }

      // 3. Update tenant info (only fields provided)
      const updatedTenant = await prisma.tenant.update({
        where: { tenantId },
        data: {
          ...(shortName && { shortName }),
          ...(legalName && { legalName }),
          ...(domain && { domain }),
          ...(email && { email }),
          ...(contact && { contact }),
          ...(country && { country }),
          ...(taxID && { taxID }),
          ...(thirdPartyReference && { thirdPartyReference }),
        }
      });

      // 4. If required_products provided, update relationships
      let updatedCount = 0;
      let productsUpdated: string[] = [];
      if (required_products && Array.isArray(required_products)) {
        // Get existing products
        const products = await prisma.product.findMany({
          where: { name: { in: required_products } },
          select: { id: true, name: true }
        });

        // Check for missing products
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

        // Update relationships
        updatedCount = await prisma.$transaction(async (tx) => {
          // Delete existing relationships for these products
          await tx.tenantProduct.deleteMany({
            where: {
              tenantId: tenantId
            }
          });

          // Create new relationships
          const created = await tx.tenantProduct.createMany({
            data: products.map(product => ({
              tenantId: tenantId,
              productId: product.id,
              enabled: true
            }))
          });

          return created.count;
        });

        productsUpdated = products.map(p => p.name);
      }

      return reply.status(200).send({
        status: 'success',
        message: 'Tenant updated successfully',
        data: {
          tenant: updatedTenant,
          updatedProductsCount: updatedCount,
          products: productsUpdated
        }
      });

    } catch (error) {
      req.log.error({
        error: error.message,
        stack: error.stack,
        params: req.params,
        body: req.body
      });

      return reply.status(500).send({
        status: 'error',
        code: 'UPDATE_FAILED',
        message: 'Failed to update tenant',
        ...(process.env.NODE_ENV === 'development' && {
          details: error.message
        })
      });
    }
  }
);


  app.get("/tenants/:tenantId", { preHandler: authMiddleware }, async (req, reply) => {
    const t = await retrieveTenant((req.params as any).tenantId);
    reply.send(t);
  });

  // Criar nova API Key para um tenant
  app.post(
  "/tenants/:tenantId/apikeys",
  {
    preHandler: [authMiddleware, authorizeTenantAdmin],
  },
  async (req, reply) => {
  const { tenantId } = req.params as { tenantId: string };
  const { name } = req.body as { name: string };

  // Request validation
  if (!name?.trim()) {
    return reply.status(400).send({ 
      error: "API key name is required",
      details: {
        expected: "Non-empty string in request body",
        received: name
      }
    });
  }

  if (!tenantId?.trim()) {
    return reply.status(400).send({ 
      error: "Tenant ID is required",
      details: {
        expected: "Valid tenant ID in URL params",
        received: tenantId
      }
    });
  }

  try {
    logger.info(`Generating API key for tenant ${tenantId}`, {
      action: "api_key_generation",
      tenantId,
      keyName: name
    });

    const apiKey = await generateApiKeyForTenant(tenantId, name);
    
    logger.info(`Successfully generated API key ${apiKey.apiKeyId}`, {
      action: "api_key_created",
      tenantId,
      keyId: apiKey.apiKeyId
    });

    return reply.status(201).send({
      success: true,
      apiKey,
    });

  } catch (err) {
    logger.error("API key generation failed", {
      error: err instanceof Error ? err.message : "Unknown error",
      stack: err instanceof Error ? err.stack : undefined,
      tenantId,
      keyName: name
    });

    const statusCode = err.message.includes("not found") ? 404 : 500;
    const userMessage = statusCode === 404 
      ? "Tenant not found" 
      : "Failed to generate API key";

    return reply.status(statusCode).send({ 
      error: userMessage,
      ...(process.env.NODE_ENV === 'development' && {
        details: err instanceof Error ? err.message : undefined
      })
    });
  }
}
);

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
  const { tenantId, apiKeyId } = req.params as { tenantId: string, apiKeyId: string };
  const keys = await checkApiKey(tenantId, apiKeyId);

  if (!keys) {
    return reply.code(404).send({ error: "API Key not found" });
  }

  reply.send(keys);
});

  // Revogar uma API Key
  app.delete("/tenants/:tenantId/apikeys/:apiKeyId/revoke", 
    {  preHandler: [authMiddleware, authorizeTenantAdmin]}, 
    async (req, reply) => {
    const { tenantId, apiKeyId } = req.params as { tenantId: string; apiKeyId: string };
    const revoked = await revokeApiKey(tenantId,apiKeyId);
    reply.send(revoked);
  });
  }