import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import  prisma  from "../database/index.js"; // ajuste o caminho conforme seu projeto
import { jwtVerify, createRemoteJWKSet } from "jose";
import { verify } from "../routes/verify.backend.route.js";

export async function authorizeTenantAdmin(req: FastifyRequest, reply: FastifyReply) {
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
    
   } catch (err) {
     return reply.code(401).send({ error: "Invalid token", details: err.message });
   }
  } 

