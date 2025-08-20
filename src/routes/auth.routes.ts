import { FastifyInstance } from "fastify";
import { createUserWithToken, getUser } from "../services/user.service.js";
import { createTenantUserWithToken, deleteTenantUser, updateTenantUser, listUsers } from "../services/user.service.js";
import {loginUser} from "../services/user.service.js";
import { verifyToken } from "../utils/auth.js";
import {normalizeUserData} from "../utils/auth.js"
import { authMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { authorizeTenantAdmin } from "../middleware/authorizeAdmin.js";
import { authorizeAdminOrTenantAdmin } from "../middleware/auth.middleware.js";
import logger from "../utils/logger.js";

export default async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (req, reply) => {
    const { firstName,lastName, sex, email, password, role } = normalizeUserData(req.body);
    const res = await createUserWithToken(firstName, lastName, sex, email, password, role);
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

  app.post("/tenant/auth/register", 
    {
  preHandler:[ authorizeAdminOrTenantAdmin]
}
,
 async (req, reply) => {
      const { firstName, lastName, sex, email, password, role, tenantId } = normalizeUserData(req.body);
    const res = await createTenantUserWithToken(firstName, lastName, sex, email, password, role, tenantId);
    reply.code(201).send(res);
});

// PUT /tenant/auth/users/:userId
app.put("/tenant/users", {
  preHandler: [authorizeAdminOrTenantAdmin, authMiddleware]
}, async (req, reply) => {
  const email = req.query.email;
  const updates = normalizeUserData(req.body); // pode ser parcial

  try {
    const updated = await updateTenantUser(email, updates);
    reply.code(204).send(updated);
  } catch (err) {
    reply.code(400).send({ error: "Update failed", message: err.message });
  }
});

app.get("/tenant/users", {
  preHandler: [authorizeAdminOrTenantAdmin]
}, async (req, reply) => {
  try {
    const tenantId = (req as any).user?.tenantId;

    if (!tenantId) {
      return reply.code(400).send({ error: "Missing tenantId from token." });
    }
    const users = await listUsers(tenantId);

    reply.send({ users });
  } catch (error) {
    console.error("Failed to list users:", error);
    reply.code(500).send({ error: "Internal server error: Failed to list users" });
  }
});

app.get("/tenant/user", {
  preHandler: [authorizeAdminOrTenantAdmin]
}, async (req, reply) => {
  try {
    const tenantId = (req as any).user?.tenantId;

    if (!tenantId) {
      return reply.code(400).send({ error: "Missing tenantId from token." });
    }
    const email = req.query.email;
    if (!email) {
      return reply.code(400).send({ error: "Missing email from request parameters." });
    }
    const users = await getUser(email);

    reply.send({ users });
  } catch (error) {
    console.error("Failed to list users:", error);
    reply.code(500).send({ error: "Internal server error: Failed to list users" });
  }
});
// DELETE /tenant/auth/users/:userId
app.delete("/tenant/users", {
  preHandler: [authorizeAdminOrTenantAdmin, authMiddleware]
}, async (req, reply) => {
  const email = req.query.email;
  try {
    await deleteTenantUser(email);
    reply.code(204).send({"message":"Deleted successfully"});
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