import { FastifyInstance } from "fastify";
import { createTenant, retrieveTenant } from "../services/tenant.service.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { emailRegex, phoneRegex, domainRegex, validateCountry } from "../utils/validators.js";
import { genClientSecret } from "../utils/secret";
import { generateApiKeyForTenant, listApiKeys, revokeApiKey, checkApiKey } from "../services/apikeys.service";
import { normalizeUserData } from "../utils/auth.js";

export default async function tenantRoutes(app: FastifyInstance) {
  app.post("/tenants", { preHandler: [authMiddleware, authorizeAdmin] }, async (req, reply) => {
  const { shortName, legalName, domain, email, contact, country, taxID } = normalizeUserData(req.body);

  // Validações
  if (!emailRegex.test(email)) return reply.code(400).send({ error: "Invalid email" });
  if (!phoneRegex.test(contact)) return reply.code(400).send({ error: "Invalid contact" });
  if (!domainRegex.test(domain)) return reply.code(400).send({ error: "Invalid domain" });
  if (!validateCountry(country)) return reply.code(400).send({ error: "Invalid country" });

  // 👇 Pega o usuário do middleware
  const user = (req as any).user;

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
    createdBy: user.sub, // 👈 associa o tenant ao criador (usuário logado)
  });

  return reply.send({ tenant: saveTenant, clientSecret: secret, tenantId });
});


  app.get("/tenants/:tenantId", { preHandler: authMiddleware }, async (req, reply) => {
    const t = await retrieveTenant((req.params as any).tenantId);
    reply.send(t);
  });


  // Criar nova API Key para um tenant
  app.post("/tenants/:tenantId/apikeys", { preHandler: authMiddleware }, async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const apiKey = await generateApiKeyForTenant(tenantId);
    reply.send(apiKey);
  });

  // Listar todas as API Keys de um tenant
  app.get("/tenants/:tenantId/apikeys", { preHandler: authMiddleware }, async (req, reply) => {
    const { tenantId } = req.params as { tenantId: string };
    const keys = await listApiKeys(tenantId);
    reply.send(keys);
  });

    app.get("/tenants/:tenantId/apikeys/:key/check", { preHandler: authMiddleware }, async (req, reply) => {
    const { tenantId, key } = req.params as { tenantId: string, key: string };
    const keys = await checkApiKey(tenantId, key);
    reply.send(keys);
  });

  // Revogar uma API Key
  app.delete("/tenants/:tenantId/apikeys/:key/revoke", { preHandler: authMiddleware }, async (req, reply) => {
    const { tenantId, key } = req.params as { tenantId: string; key: string };
    const revoked = await revokeApiKey(tenantId,key);
    reply.send(revoked);
  });
  }