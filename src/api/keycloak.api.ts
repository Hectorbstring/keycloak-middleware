import dotenv from "dotenv";
dotenv.config();

import logger from "../utils/logger.js"; // certifique-se que o caminho está correto

let kc: any;

async function getKeycloakAdmin() {
  if (!kc) {
    const { default: KeycloakAdminClient } = await import("@keycloak/keycloak-admin-client");
    kc = new KeycloakAdminClient({
      baseUrl: process.env.KEYCLOAK_URI,
      realmName: process.env.KEYCLOAK_MASTER_REALM,
    });
    logger.info("Instanciado novo KeycloakAdminClient");
  }

  logger.info("Autenticando como admin no Keycloak...");
  await kc.auth({
    username: process.env.KEYCLOAK_ADMIN_USERNAME!,
    password: process.env.KEYCLOAK_ADMIN_PASSWORD!,
    grantType: "password",
    clientId: process.env.KEYCLOAK_ADMIN_CLIENTID!,
  });
  logger.info("Autenticação com Keycloak bem-sucedida");

  return kc;
}

export async function createKeycloakRealm(realmName: string, displayName?: string) {
  const kc = await getKeycloakAdmin();

  logger.info({ realm: realmName }, "Verificando se realm já existe...");
  const existingRealms = await kc.realms.find();
  if (existingRealms.some((r: any) => r.realm === realmName)) {
    logger.warn({ realm: realmName }, "Realm já existe. Abortando criação.");
    throw new Error(`Realm "${realmName}" já existe.`);
  }

  logger.info({ realm: realmName }, "Criando novo realm...");
  await kc.realms.create({
    realm: realmName,
    enabled: true,
    displayName: displayName || realmName,
    sslRequired: "external",
    registrationAllowed: true,
    loginWithEmailAllowed: true,
  });

  logger.info({ realm: realmName }, "Realm criado com sucesso");
  return { realm: realmName };
}

export async function createKeycloakClient({
  realm,
  clientId,
  clientSecret,
  name,
  tenantId,
}: {
  realm: string;
  clientId: string;
  clientSecret?: string;
  name?: string;
  tenantId: string;
}) {
  const kc = await getKeycloakAdmin();

  logger.info({ realm, clientId }, "Verificando se client já existe...");
  const existing = await kc.clients.find({ realm, clientId });
  if (existing.length > 0) {
    logger.warn({ clientId }, "Client já existe. Retornando existente.");
    return existing[0];
  }

  logger.info({ clientId, realm }, "Criando novo client no Keycloak...");
  const newClient = await kc.clients.create({
    realm,
    clientId,
    name,
    enabled: true,
    publicClient: !clientSecret,
    secret: clientSecret,
    protocol: "openid-connect",
    protocolMappers: [
      {
        name: "tenantId",
        protocol: "openid-connect",
        protocolMapper: "oidc-usermodel-attribute-mapper",
        config: {
          "tenantId": tenantId,
          "user.attribute": "tenantId",
          "claim.name": "tenantId",
          "jsonType.label": "String",
          "id.token.claim": "true",
          "access.token.claim": "true",
        },
      },
    ],
  });

  logger.info({ clientId, realm }, "Client criado com sucesso");
  return kc.clients.findOne({
    id: newClient.id!,
    realm,
  });
}
