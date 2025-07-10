import { FastifyInstance } from "fastify";
import { createUserWithToken } from "../services/user.service.js";
import { createTenantUserWithToken, deleteTenantUser, updateTenantUser, listUsers } from "../services/user.service.js";
import {loginUser} from "../services/user.service.js";
import { verifyToken } from "../utils/auth.js";
import {normalizeUserData} from "../utils/auth.js"
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "../middleware/authorizeAdmin.js";
import { authorizeAdminOrTenantAdmin } from "../middleware/auth.middleware.js";

export default async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (req, reply) => {
    const { fullname, sex, email, password, role } = normalizeUserData(req.body);
    const res = await createUserWithToken(fullname, sex, email, password, role);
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

  app.post("/tenant/auth/register", {
  preHandler:[ authorizeAdminOrTenantAdmin]
}, async (req, reply) => {
      const { fullname, sex, email, password, role, tenantId } = normalizeUserData(req.body);
    const res = await createTenantUserWithToken(fullname, sex, email, password, role, tenantId);
    reply.code(201).send(res);
});

// PUT /tenant/auth/users/:userId
app.put("/tenant/auth/users/:userId", {
  preHandler: [authorizeAdminOrTenantAdmin, authMiddleware]
}, async (req, reply) => {
  const { userId } = req.params;
  const updates = normalizeUserData(req.body); // pode ser parcial

  try {
    const updated = await updateTenantUser(userId, updates);
    reply.code(200).send(updated);
  } catch (err) {
    reply.code(400).send({ error: "Update failed", message: err.message });
  }
});

app.get("/tenant/users", {
  preHandler: [authorizeAdminOrTenantAdmin]
}, async (req, reply) => {
  try {
    
    // const tenant = normalizeUserData(req.body);
    // const tenantId=tenant.tenantId;

    // if (!tenantId) {
    //   return reply.code(400).send({ error: "Missing tenantId from token." });
    // }

    const users = await listUsers("80f19ab2-7af0-4bdc-9542-1a4c2d32918b");

    reply.send({ users });
  } catch (error) {
    console.error("Failed to list users:", error);
    reply.code(500).send({ error: "Internal server error" });
  }
});

// DELETE /tenant/auth/users/:userId
app.delete("/tenant/auth/users/:userId", {
  preHandler: [authorizeAdminOrTenantAdmin, authMiddleware]
}, async (req, reply) => {
  const { userId } = req.params;

  try {
    await deleteTenantUser(userId);
    reply.code(204).send();
  } catch (err) {
    reply.code(400).send({ error: "Delete failed", message: err.message });
  }
});



  app.post("/tenant/auth/login", async (req, reply) => {
  const { email, password } = req.body;
  try {
    const res = await loginUser(email, password);
    reply.send(res);
  } catch (err) {
    reply.code(401).send({ error: "Unauthorized", message: err.message });
  }
});
}