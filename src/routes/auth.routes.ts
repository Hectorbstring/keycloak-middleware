// src/routes/auth.routes.ts
import { FastifyInstance } from "fastify";
import { createUserWithToken } from "../services/user.service";

export default async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const { email, password, role, tenantId } = request.body as {
      email: string;
      password: string;
      role: "ADMIN" | "MANAGER" | "TECH";
      tenantId?: string;
    };

    try {
      const { user, token } = await createUserWithToken(email, password, role, tenantId);
      return reply.status(201).send({ user, token });
    } catch (error: any) {
      return reply.status(400).send({ error: error.message });
    }
  });
}
