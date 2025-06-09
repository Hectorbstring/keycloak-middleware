import fastify, { FastifyReply, FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import {
  createTenant,
  retrieveTenant,
} from "./services/tenant.service";

import { generateApiKeyForTenant, revokeApiKey, verifyApiKey } from "./services/apikeys.service";



const app = fastify({
  trustProxy: true,
  logger: true,
});

app.register(cors, {
  origin: true,
});

const start = async () => {
  app.get("/", async (request: FastifyRequest, reply: FastifyReply) => {
    return reply
      .status(200)
      .send({ message: "Hello to Keycloak Intermediary API" });
  });

  // create tennant
  app.post(
    "/api/tenants",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { name, domain } = request.body as { name: string; domain: string };

      const {saveTenant} = await createTenant(name, domain);

      return reply.status(200).send(saveTenant);
    }
  );

  // retrieve tennant information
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

  // revoke api key
  app.delete(
    "/api/tenants/:tenantId/apikeys",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as {
        tenantId: string
      };

      const apiKey = request.headers['x-api-key'];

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

  //verify api key
  app.get(
    "/api/tenants/:tenantId/apikeys/verify",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = request.params as {
        tenantId: string
      };

      const apiKey = request.headers['x-api-key'];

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
  console.warn("⚠️ Warning: PORT is not defined in .env, using default 3355");
}

start();
