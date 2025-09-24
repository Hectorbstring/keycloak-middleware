import "../database/index"; // sem extensão (preferido TS)
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import KeycloakAdminClient from "@keycloak/keycloak-admin-client";
import prisma from "../database/index.js"; // Ajustar se o TS permitir
import fetch from "node-fetch";
import dotenv from "dotenv";
import { UserRole } from "@prisma/client";
import { maskSensitiveInObject } from "../routes/verify.backend.route.js";

dotenv.config();


// Variáveis de ambiente
const JWT_SECRET = process.env.JWT_SECRET;
const KEYCLOAK_URI = process.env.KEYCLOAK_URI!;
const KEYCLOAK_REALM = process.env.KEYCLOAK_CLIENTS_REALM!;
const KEYCLOAK_ADMIN_USERNAME = process.env.KEYCLOAK_ADMIN_USERNAME!;
const KEYCLOAK_ADMIN_PASSWORD = process.env.KEYCLOAK_ADMIN_PASSWORD!;
const KEYCLOAK_ADMIN_CLIENTID = process.env.KEYCLOAK_ADMIN_CLIENTID!;

export async function createUserWithToken(
  firstName: string,
  lastName: string,
  sex: string,
  email: string,
  password: string,
  role: UserRole
) {
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("User already exists");

  const hash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { firstName, lastName, sex, email, password: hash, isVerified: false, role },
  });

  const kc = new KeycloakAdminClient({ baseUrl: KEYCLOAK_URI, realmName: "master" });

  await kc.auth({
    username: KEYCLOAK_ADMIN_USERNAME,
    password: KEYCLOAK_ADMIN_PASSWORD,
    grantType: "password",
    clientId: KEYCLOAK_ADMIN_CLIENTID,
  });

  await kc.users.create({
    realm: KEYCLOAK_REALM,
    email,
    username: email,
    enabled: true,
    credentials: [{ type: "password", value: password, temporary: false }],
    attributes: { role: [role] },
  });

  if (!JWT_SECRET) {
    throw new Error("JWT_SECRET is not defined in environment variables");
  }

  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, {
    expiresIn: "1h",
  });

  return { user: { firstName, lastName, sex, email, isVerified: false, role }, token };
}

export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("Invalid credentials");

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) throw new Error("Invalid credentials");

  const params = new URLSearchParams();
  params.append("client_id", "your-client-id");
  params.append("grant_type", "password");
  params.append("username", "admin");
  params.append("password", "admin");

  const res = await fetch(
    `${KEYCLOAK_URI}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    }
  );

  if (!res.ok) throw new Error("Invalid credentials in Keycloak");

  const kcTokens = await res.json();

  if (!JWT_SECRET) throw new Error("JWT_SECRET missing");

  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { user, localToken: token, keycloakTokens: maskSensitiveInObject(kcTokens) };
}

// … (resto das funções iguais, só aplicando maskSensitiveInObject onde for logar/retornar tokens ou segredos)




