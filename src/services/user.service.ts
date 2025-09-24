
import '../database/index'; // No extension (preferred for TypeScript)
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import KeycloakAdminClient from "@keycloak/keycloak-admin-client";
import prisma from '../database/index.js'; // Adjust path as needed
import fetch from 'node-fetch';
import dotenv from 'dotenv';
import { UserRole } from '@prisma/client';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET ;
const KEYCLOAK_URI = process.env.KEYCLOAK_URI!;
const KEYCLOAK_REALM = process.env.KEYCLOAK_CLIENTS_REALM!;
const KEYCLOAK_ADMIN_USERNAME = process.env.KEYCLOAK_ADMIN_USERNAME!;
const KEYCLOAK_ADMIN_PASSWORD = process.env.KEYCLOAK_ADMIN_PASSWORD!;
const KEYCLOAK_ADMIN_CLIENTID = process.env.KEYCLOAK_ADMIN_CLIENTID!;

export async function createUserWithToken(firstName: string, lastName: string, sex: string, email: string, password: string, role: UserRole) {
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("User already exists");

  const hash = await bcrypt.hash(password, 10);

  // Cria 
  const user = await prisma.user.create({
    data: {  firstName, lastName, sex, email, password: hash, isVerified: false, role },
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
      role: [role],
    },
  });

  // Gera token local
  if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined in environment variables");
}

  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role},
    JWT_SECRET,
    { expiresIn: "1h" }
  );


return {
  user: { firstName, lastName, sex, email, isVerified: false, role },
  token
};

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
  params.append('username', "admin");
  params.append('password', "admin");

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
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { user, localToken: token, keycloakTokens: kcTokens };
}

export async function createTenantUserWithToken(
  firstName: string,
  lastName: string,
  sex: string,
  email: string,
  password: string,
  role: UserRole,
  tenantId: string
) {
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("TenantUser already exists");
  const existsTenant = await prisma.tenant.findFirst({ where: { tenantId } });
  if(!existsTenant) throw new Error("Tenant doesnt Exist");
  const hash = await bcrypt.hash(password, 10);

  // Cria localmente
  const tenantUser = await prisma.user.create({
    data: { firstName, lastName, sex, email, password: hash, isVerified: false, role, tenantId: existsTenant.tenantId },
  });

  //  Integração com Keycloak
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
      role: [role],
      tenantId: [tenantId],
    },
  });

  // Gera token local
  // const token = jwt.sign(
  //   { sub: tenantUser.id, email: tenantUser.email, role: tenantUser.role, tenantId },
  //   JWT_SECRET,
  //   { expiresIn: "1h" }
  // );



return {
  user: { firstName, lastName, sex, email, isVerified: false, role, tenantId },
};

}

export async function deleteTenantUser(email: string) {
  const tenantUser = await prisma.user.findUnique({ where: { email } });
  if (!tenantUser) throw new Error("TenantUser Not found");

  // Deleta localmente
  await prisma.user.delete({ where: { email} });

  // Conecta ao Keycloak
  const kc = new KeycloakAdminClient({ baseUrl: KEYCLOAK_URI, realmName: "master" });
  await kc.auth({
    username: KEYCLOAK_ADMIN_USERNAME,
    password: KEYCLOAK_ADMIN_PASSWORD,
    grantType: "password",
    clientId: KEYCLOAK_ADMIN_CLIENTID,
  });

  // Busca usuário no Keycloak
  const kcUsers = await kc.users.find({ realm: KEYCLOAK_REALM, email: tenantUser.email });
  const kcUser = kcUsers[0];
  if (kcUser) {
    await kc.users.del({ realm: KEYCLOAK_REALM, id: kcUser.id });
  }

  return { success: true };
}


export async function updateTenantUser(
  email: string,
  updates: Partial<{
    firstName: string;
    lastName: string;
    sex: string;
    email: string;
    password: string;
    role: UserRole;
  }>
) {
   const tenantUser = await prisma.user.findUnique({ where: { email } });
  if (!tenantUser) throw new Error("TenantUser not found");

  // Atualiza localmente
  const updatedData: any = { ...updates };
  if (updates.password) {
    updatedData.password = await bcrypt.hash(updates.password, 10);
  }

  const updatedUser = await prisma.user.update({
    where: { email },
    data: updatedData,
  });

  // Keycloak client
  const kc = new KeycloakAdminClient({ baseUrl: KEYCLOAK_URI, realmName: "master" });
  await kc.auth({
    username: KEYCLOAK_ADMIN_USERNAME,
    password: KEYCLOAK_ADMIN_PASSWORD,
    grantType: "password",
    clientId: KEYCLOAK_ADMIN_CLIENTID,
  });

  // Encontra o usuário no Keycloak
  const kcUsers = await kc.users.find({ realm: KEYCLOAK_REALM, email: tenantUser.email });
  const kcUser = kcUsers[0];
  if (!kcUser) throw new Error("User not found");

  // Prepara payload de atualização
  const kcUpdate: any = {};
  if (updates.email) kcUpdate.email = updates.email;
  if (updates.role) kcUpdate.attributes = { ...kcUser.attributes, role: [updates.role] };

  if (Object.keys(kcUpdate).length > 0) {
    await kc.users.update({ realm: KEYCLOAK_REALM, id: kcUser.id }, kcUpdate);
  }

  if (updates.password) {
    await kc.users.resetPassword({
      realm: KEYCLOAK_REALM,
      id: kcUser.id,
      credential: {
        type: "password",
        value: updates.password,
        temporary: false,
      },
    });
  }

  return updatedUser;
}

export async function listUsers(tenantId: string) {
  // 1. Verify tenant exists
    const tenant = await prisma.tenant.findFirst({
      where: { tenantId }
    });
    console.log('Tenant lookup result:', tenant);
      if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    if (!tenant.clientSecretHash) {
      throw new Error('Tenant client secret is missing');
    }
  try {

    return await prisma.user.findMany({
      where: { tenantId: tenant.id },
    });
  } catch (error) {
    console.error(`Error fetching users for tenant ${tenantId}:`, error);
    throw new Error("Failed to list users for tenant");
  }
}
export async function getUser(email: string){
  try{
    return await prisma.user.findUnique({
        where: {email},
    });
  }
  catch(error){
    throw new Error("Failed to get user");
  }
}



export async function loginTenantUser(email: string, password: string) {
  const tenantUser = await prisma.user.findUnique({ where: { email } });
  if (!tenantUser) throw new Error("Invalid credentials");

  const isPasswordValid = await bcrypt.compare(password, tenantUser.password);
  if (!isPasswordValid) throw new Error("Invalid credentials");

  // Login no Keycloak via Password Grant
  const params = new URLSearchParams();
  params.append('client_id', 'your-client-id'); // ajuste conforme necessário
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

  // Token local
  const token = jwt.sign(
    {
      sub: tenantUser.id,
      email: tenantUser.email,
      role: tenantUser.role,
      tenantId: tenantUser.tenantId,
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return { tenantUser, localToken: token, keycloakTokens: kcTokens };
}

