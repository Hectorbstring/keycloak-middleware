import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import { authorizeAdmin } from "./authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "./authorizeAdmin.js";
import { jwtVerify, createRemoteJWKSet } from "jose";

function maskSensitive(obj: any): any {
  if (!obj) return obj;
  const copy = { ...obj };
  if (copy.token) copy.token = "***masked***";
  if (copy.password) copy.password = "***masked***";
  if (copy.clientSecret) copy.clientSecret = "***masked***";
  if (copy.email) copy.email = "***masked***";
  if (copy.sub) copy.sub = "***masked***";
  return copy;
}

export async function authMiddleware(req: FastifyRequest, reply: FastifyReply) {
  const JWKS = createRemoteJWKSet(
    new URL("https://auth.verify-idx.com/realms/verifyidx/protocol/openid-connect/certs")
  );

  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return reply.code(401).send({ error: "Missing token" });

  const token = h.slice(7);

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: "https://auth.verify-idx.com/realms/verifyidx",
      audience: "account",
    });

    (req as any).user = payload;
    console.log("User claims:", maskSensitive(payload));
  } catch (err: any) {
    return reply.code(401).send({ error: "Invalid token", details: err.message });
  }
}

export async function authDevMiddleware(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return reply.code(401).send({ error: "Missing token" });

  try {
    const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET!);
    (req as any).user = decoded;
    console.log("Dev user claims:", maskSensitive(decoded));
  } catch {
    return reply.code(401).send({ error: "Invalid token" });
  }
}

export async function authorizeAdminOrTenantAdmin(req: FastifyRequest, reply: FastifyReply) {
  try {
    console.log("Tentando como ADMIN");
    return await authorizeAdmin(req, reply);
  } catch (error) {
    console.log("Falhou como ADMIN, tentando TENANT_ADMIN");
    try {
      return await authorizeTenantAdmin(req, reply);
    } catch (error) {
      return reply.code(403).send({ error: "Forbidden: Admin or TenantAdmin required" });
    }
  }
}
