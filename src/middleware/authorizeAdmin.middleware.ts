import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import  prisma  from "../database/index.js"; // ajuste o caminho conforme seu projeto

export async function authorizeAdmin(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) {
    return reply.code(401).send({ error: "Missing token" });
  }

  try {
    const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET!) as { email: string };
    if (!decoded?.email) {
      return reply.code(400).send({ error: "Invalid token payload" });
    }

    const user = await prisma.user.findUnique({ where: { email: decoded.email } });
    if (!user) {
      return reply.code(404).send({ error: "User not found" });
    }

    (req as any).user = user;

    if (user.role !== "ADMIN") {
      return reply.code(403).send({ error: "Admin required" });
    }

    return true; // ✅ garante que o fluxo continue

  } catch (err) {
    return reply.code(401).send({ error: "Invalid or expired token" });
  }
}
