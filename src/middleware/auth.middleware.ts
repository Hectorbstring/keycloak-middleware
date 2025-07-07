import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import { authorizeAdmin } from "./authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "./authorizeAdmin.js";
import { jwtVerify, createRemoteJWKSet } from "jose";
import { verify } from "../routes/verify.backend.route.js";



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
      audience: "account", // ou "nextjs" conforme seu clientId
    });

    (req as any).user = payload; // aqui você tem claims como tenantId, email, role etc
    //  verify(req, reply);
  } catch (err) {
    return reply.code(401).send({ error: "Invalid token", details: err.message });
  }
}


export async function authDevMiddleware(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return reply.code(401).send({ error: "Missing token" });
  try {
   
    const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET!);
    console.log(decoded);
    (req as any).user = decoded;
    console.log((req as any).user)
  } catch { return reply.code(401).send({ error: "Invalid token" }); }
}


export async function authorizeAdminOrTenantAdmin(req: FastifyRequest, reply: FastifyReply) {
  try {
    console.log("tentando como ADMIN");
    return await authorizeAdmin(req, reply); // ✅ retorna
  } catch (error) {
    console.log("falhou como ADMIN, tentando TENANT_ADMIN");

    try {
      return await authorizeTenantAdmin(req, reply); // ✅ retorna
    } catch (error) {
      return reply.code(403).send({ error: "Forbidden: Admin or TenantAdmin required" });
    }
  }
}




