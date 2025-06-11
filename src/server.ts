import fastify, { FastifyReply, FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import bcrypt from "bcryptjs";
import {
  createTenant,
  retrieveTenant,
} from "./services/tenant.service";

import {
  generateApiKeyForTenant,
  revokeApiKey,
  verifyApiKey,
} from "./services/apikeys.service";

import authRoutes from "./routes/auth.routes";




const app = fastify({
  trustProxy: true,
  logger: true,
});

app.register(cors, {
  origin: true,
});

// Regex helpers
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const contactRegex = /^\+?[0-9]{7,15}$/;
const domainRegex = /^[a-zA-Z0-9-]+\.()$/;
const countryCodeRegex = /^[a-z]{2}$/i;

app.register(authRoutes);

const start = async () => {
  app.get("/", async (request: FastifyRequest, reply: FastifyReply) => {
    return reply
      .status(200)
      .send({ message: "Hello to Keycloak Intermediary API" });
  });

  // create tenant
  app.post(
    "/api/tenants",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const {
        shortName,
        domain,
        legalName,
        email,
        contact,
        country,
        taxID,
        token,
      } = request.body as {
        shortName: string;
        domain: string;
        legalName: string;
        email: string;
        contact: string;
        country: string;
        taxID: string;
        token: string;
      };

      // Autenticação fictícia para usuário de serviço (ajuste conforme necessário)
      if (!token || token !== process.env.SERVICE_USER_TOKEN) {
        return reply.status(401).send({ error: "Token de serviço inválido" });
      }

      // Validações
      if (!emailRegex.test(email)) {
        return reply.status(400).send({ error: "Email inválido" });
      }

      if (!contactRegex.test(contact)) {
        return reply.status(400).send({ error: "Contacto inválido" });
      }

      if (!domainRegex.test(domain)) {
        return reply.status(400).send({ error: "Domínio inválido" });
      }

      if (!countryCodeRegex.test(country)) {
        return reply.status(400).send({ error: "Código de país inválido" });
      }

      // Gerar client secret hash
      const clientSecret = Math.random().toString(36).slice(2, 15);
      const hashedSecret = await bcrypt.hash(clientSecret, 10);

      const { saveTenant } = await createTenant(
        shortName,
        domain,
        legalName,
        email,
        contact,
        country,
        taxID,
        hashedSecret
      );

      return reply.status(200).send({
        ...saveTenant,
        clientSecret, // você pode remover isso da resposta se quiser ocultar o segredo real
      });
    }
  );

  // retrieve tenant information
  app.get(
    "/api/tenants/:tenantId",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as { tenantId: string };
      const retrievedTenant = await retrieveTenant(tenantId);
      return reply.status(200).send(retrievedTenant);
    }
  );

  // generate API key
  app.post(
    "/api/tenants/:tenantId/apikeys",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as { tenantId: string };
      const generate = await generateApiKeyForTenant(tenantId);
      return reply.status(200).send(generate);
    }
  );

  // revoke API key
  app.delete(
    "/api/tenants/:tenantId/apikeys",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as { tenantId: string };
      const apiKey = request.headers["x-api-key"];

      if (!apiKey) {
        return reply.status(401).send({ message: "API key is required" });
      }

      const isValid = await revokeApiKey(tenantId, apiKey as string);

      if (!isValid) {
        return reply.status(401).send({ message: "Invalid API key" });
      }

      return reply.status(200).send({ message: "Key revoked!" });
    }
  );

  // verify API key
  app.get(
    "/api/tenants/:tenantId/apikeys/verify",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as { tenantId: string };
      const apiKey = request.headers["x-api-key"];

      if (!apiKey) {
        return reply.status(401).send({ message: "API key is required" });
      }

      const isValid = await verifyApiKey(tenantId, apiKey as string);

      if (!isValid) {
        return reply.status(401).send({ message: "Invalid API key" });
      }

      return reply.status(200).send({ isValid });
    }
  );

  try {
    await app.listen({
      host: "0.0.0.0",
      port: process.env.PORT ? Number(process.env.PORT) : 3355,
    });
    console.log("server running");
  } catch (err) {
    process.exit(1);
  }
};

if (!process.env.PORT) {
  console.warn("⚠️ PORT is not defined in .env, using default 3355");
}

start();
