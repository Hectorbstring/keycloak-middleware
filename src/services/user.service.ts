import '../database/index'; // No extension (preferred for TypeScript)
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import jwt from "jsonwebtoken";
import KeycloakAdminClient from "@keycloak/keycloak-admin-client";
import prisma from '../database/index.js'; // Adjust path as needed
import fetch from 'node-fetch';

const JWT_SECRET = process.env.JWT_SECRET || "secret";
const KEYCLOAK_URI = process.env.KEYCLOAK_URI!;
const KEYCLOAK_REALM = process.env.KEYCLOAK_CLIENTS_REALM!;
const KEYCLOAK_ADMIN_USERNAME = process.env.KEYCLOAK_ADMIN_USERNAME!;
const KEYCLOAK_ADMIN_PASSWORD = process.env.KEYCLOAK_ADMIN_PASSWORD!;
const KEYCLOAK_ADMIN_CLIENTID = process.env.KEYCLOAK_ADMIN_CLIENTID!;

export async function createUserWithToken(email: string, password: string, role: UserRole, tenantId: string, clientID: string) {
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("User already exists");

  const hash = await bcrypt.hash(password, 10);

  // Cria localmente
  const user = await prisma.user.create({
    data: { email, password: hash, isVerified: false, role, tenantId, clientID },
  });

  
  // 🔐 Integração com Keycloak
  const kc = new KeycloakAdminClient({
    baseUrl: KEYCLOAK_URI,
    realmName: "master",
  });

  await kc.auth({
    username: KEYCLOAK_ADMIN_USERNAME,
    password: KEYCLOAK_ADMIN_PASSWORD,
    grantType: "password",
    clientId: KEYCLOAK_ADMIN_CLIENTID,
  });

  // Cria usuário no Keycloak
  await kc.users.create({
    realm: KEYCLOAK_REALM,
    email,
    username: email,
    enabled: true,
    credentials: [
      {
        type: "password",
        value: password,
        temporary: false,
      },
    ],
    attributes: {
      tenantId: tenantId ? [tenantId] : [],
      role: [role],
    },
  });

  // Gera token local
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, tenantId: user.tenantID},
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { user, token };
}


export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("Invalid credentials");

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) throw new Error("Invalid credentials");

  // Login no Keycloak via Password Grant
  const params = new URLSearchParams();
  params.append('client_id', 'your-client-id'); // ajuste para seu clientId no Keycloak
  params.append('grant_type', 'password');
  params.append('username', email);
  params.append('password', password);

  const res = await fetch(`${KEYCLOAK_URI}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    throw new Error("Invalid credentials in Keycloak");
  }

  const kcTokens = await res.json();

  // Opcional: também gerar seu token JWT local (ou usar só o do Keycloak)
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      clientID: user.clientID,
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { user, localToken: token, keycloakTokens: kcTokens };
}
