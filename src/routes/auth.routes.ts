import { FastifyInstance } from "fastify";
import { createUserWithToken } from "../services/user.service.js";
import {loginUser} from "../services/user.service.js";
import { verifyToken } from "../utils/auth";






export default async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (req, reply) => {
    const { email, password, role, tenantId, clientID } = req.body;
    console.log(clientID);
    const res = await createUserWithToken(email, password, role, tenantId, clientID);
    reply.code(201).send(res);
  });

  app.post("/auth/login", async (req, reply) => {
  const { email, password } = req.body;
  try {
    const res = await loginUser(email, password);
    reply.send(res);
  } catch (err) {
    reply.code(401).send({ error: "Unauthorized", message: err.message });
  }
});
}


