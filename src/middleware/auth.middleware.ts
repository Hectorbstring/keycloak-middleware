import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";

export async function authMiddleware(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return reply.code(401).send({ error: "Missing token" });
  try {
   
    const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET!);
    (req as any).user = decoded;
    console.log(req.body)
  } catch { return reply.code(401).send({ error: "Invalid token" }); }
}


