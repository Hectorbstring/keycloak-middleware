// src/routes/auth.ts
import { FastifyInstance } from "fastify";
import jwt from "jsonwebtoken";
import prisma from '../database/index.js';

export async function verifyRoutes(fastify: FastifyInstance) {
  fastify.post("/verify/auth", async (request, reply) => {
    const authHeader = request.headers["authorization"];
    const apiKey = request.headers["apikey"];
    const tenantIdentifier = request.headers["tenantid"];

    // Caso 1: JWT
    if (authHeader) {
      try {
        const token = authHeader.split(" ")[1]; // Remove o "Bearer "
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { email} = decoded;
        console.log(decoded);
        if (!email ) {
          return reply.status(401).send({ valid: false, error: "Invalid JWT payload" });
        }

        const user = await prisma.user.findFirst({
          where: {
            email,
          },
        });

        if (!user) {
          return reply.status(401).send({ valid: false });
        }

        return user;
      } catch (err) {
        console.error("JWT verification failed:", err);
        return reply.status(401).send({ valid: false, error: "Invalid JWT" });
      }
    }

    // Caso 2: API Key + tenantId
    if (apiKey && tenantIdentifier) {
      try {
        const apiKeyEntry = await prisma.apiKey.findFirst({
          where: {
            key: apiKey,
            status: "ACTIVE", // ou outro valor que você usa para status válido
            tenant: {
              tenantId: tenantIdentifier,
            },
          },
          include: {
            tenant: true,
          },
        });

        if (!apiKeyEntry) {
          return reply.status(401).send({ valid: false });
        }

        return { valid: true };
      } catch (err) {
        console.error("API Key check failed:", err);
        return reply.status(500).send({ valid: false, error: "Internal error during API Key validation" });
      }
    }

    // Nenhuma das duas opções presentes (não deveria acontecer, já validado antes)
    return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
  });
}
