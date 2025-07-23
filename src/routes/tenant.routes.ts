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
dotenv.config();

export default async function tenantRoutes(app: FastifyInstance) {
  app.post("/tenants", { preHandler: [authDevMiddleware, authorizeAdmin] }, async (req, reply) => {
  const { shortName, legalName, domain, email, contact, country, taxID, thirdPartyReference } = normalizeUserData(req.body);

  // Validações
  if (!emailRegex.test(email)) return reply.code(400).send({ error: "Invalid email" });
  if (!phoneRegex.test(contact)) return reply.code(400).send({ error: "Invalid contact" });
  if (!domainRegex.test(domain)) return reply.code(400).send({ error: "Invalid domain" });
  if (!validateCountry(country)) return reply.code(400).send({ error: "Invalid country" });
    console.log(req.user);
  // 👇 Pega o usuário do middleware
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
    createdBy: user.id, // 👈 associa o tenant ao criador (usuário logado)
    thirdPartyReference,
  });

  return reply.send({ tenant: saveTenant, clientSecret: secret, tenantId });
});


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

    if (!name) {
      return reply.status(400).send({ error: "Missing 'name' in request body" });
    }

    try {
      const apiKey = await generateApiKeyForTenant(tenantId, name);
      reply.status(201).send(apiKey);
    } catch (err) {
      console.error(err);
      reply.status(500).send({ error: "Failed to generate API key" });
    }
  }
);


  // Listar todas as API Keys de um tenant
  app.get("/tenants/:tenantId/apikeys", { preHandler: [authMiddleware, authorizeTenantAdmin] }, async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const keys = await listApiKeys(tenantId);
    reply.send(keys);
  });

  // Checkar API key
   app.get("/tenants/:tenantId/apikeys/:key/check", { preHandler: [authMiddleware, authorizeTenantAdmin] }, async (req, reply) => {
  const { tenantId, key } = req.params as { tenantId: string, key: string };
  const keys = await checkApiKey(tenantId, key);

  if (!keys) {
    return reply.code(404).send({ error: "API Key not found" });
  }

  reply.send(keys);
});


  // Revogar uma API Key
  app.delete("/tenants/:tenantId/apikeys/:key/revoke", {  preHandler: [authMiddleware, authorizeTenantAdmin]}, async (req, reply) => {
    const { tenantId, key } = req.params as { tenantId: string; key: string };
    const revoked = await revokeApiKey(tenantId,key);
    reply.send(revoked);
  });
  }