import { FastifyReply, FastifyRequest } from "fastify";
export async function authorizeAdmin(req: FastifyRequest, reply: FastifyReply) {
  if ((req as any).user.role !== "ADMIN") return reply.code(403).send({ error: "Admin required" });
}

