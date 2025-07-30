import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import prisma from "../database/index.js";
import logger from "../utils/logger.js";

const client = jwksClient({
  jwksUri: "https://auth.verify-idx.com/realms/verifyidx/protocol/openid-connect/certs",
});

function getKey(header: any, callback: any) {
  client.getSigningKey(header.kid, function (err, key) {
    const signingKey = key?.getPublicKey();
    callback(null, signingKey);
  });
}


export async function verifyRoutes(fastify: FastifyInstance) {
  fastify.post("/verify/auth", async (request, reply) => {
    const authHeader = request.headers["authorization"];
    const apiKey = request.headers["apikey"];
    const tenantIdentifier = request.headers["tenantid"];

    // Caso 1: JWT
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
              if (err) {
                console.error("Token verification error:", err);
                reject(new Error("Invalid token"));
              } else {
                resolve(decoded);
              }
            }
          );
        });

        const { email, tenantId } = decoded;

        if (!email || !tenantId) {
          return reply.status(401).send({ valid: false, error: "Invalid JWT payload" });
        }

        const user = await prisma.tenantUser.findUnique({
          where: { email, tenantId },
        });

        if (!user) {
          return reply.status(401).send({ valid: false, error: "User not found" });
        }

        return reply.send({ valid: true, user });

      } catch (err) {
        console.error("JWT verification failed:", err);
        return reply.status(401).send({ valid: false, error: err.message || "Invalid JWT" });
      }
    }

    // Caso 2: API Key + tenantId
    if (apiKey && tenantIdentifier) {
      try {
        const apiKeyEntry = await prisma.apiKey.findFirst({
          where: {
            key: apiKey,
            tenantId: tenantIdentifier,
          }
        });

        if (!apiKeyEntry) {
          return reply.status(401).send({ valid: false, error: "API key not found" });
        }
        
        if (apiKeyEntry.status !== "ACTIVE") {
          return reply.status(401).send({ valid: false, error: "API key not active" });
        }

        return reply.send({ valid: true });
      } catch (err) {
        console.error("API Key check failed:", err);
        return reply.status(500).send({ valid: false, error: "Internal server error" });
      }
    }

    // Nenhuma das duas opções presentes
    return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
  });
}
export async function verify(request: FastifyRequest, reply: FastifyReply){
  const authHeader = request.headers["authorization"];
    const apiKey = request.headers["apikey"];
    const tenantIdentifier = request.headers["tenantid"];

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

        console.log(decoded);
        const { email, tenantId } = decoded;

        if (!email || !tenantId) {
          return reply.status(401).send({ valid: false, error: "Payload inválido no JWT" });
        }

        const user = await prisma.tenantUser.findUnique({
          where: {
            email,
            tenantId,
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
          return reply.status(401).send({ valid: false, error: "No apikey entry" });
        }

        return { valid: true };
      } catch (err) {
        console.error("API Key check failed:", err);
        return reply.status(500).send({ valid: false, error: "Internal error during API Key validation" });
      }
    }

    // Nenhuma das duas opções presentes (não deveria acontecer, já validado antes)
    return reply.status(400).send({ valid: false, error: "Missing authentication headers" });
}
