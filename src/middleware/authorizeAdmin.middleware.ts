import { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import  prisma  from "../database/index.js"; // ajuste o caminho conforme seu projeto

export async function authorizeAdmin(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) {
    throw new Error("Missin Token"); 
  }

  try {
    const decoded = jwt.verify(h.slice(7), process.env.JWT_SECRET!) as { email: string };
    if (!decoded?.email) {
      throw new Error("Invalid token payload")
    }

    const user = await prisma.user.findUnique({ where: { email: decoded.email } });
    if (!user) {
      throw new Error("User not found")
    }

    (req as any).user = user;

    if (user.role !== "ADMIN") {
      throw new Error("Admin required");
    }

    return true; // ✅ garante que o fluxo continue

  } catch (err) {
     throw new Error("Invalid or expired token");
  }
}
