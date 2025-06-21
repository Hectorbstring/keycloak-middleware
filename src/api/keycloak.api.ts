import dotenv from "dotenv";
dotenv.config();

let kc: any;

async function getKeycloakAdmin() {
  if (!kc) {
    const { default: KeycloakAdminClient } = await import("@keycloak/keycloak-admin-client");
    kc = new KeycloakAdminClient({
      baseUrl: process.env.KEYCLOAK_URI,
      realmName: process.env.KEYCLOAK_MASTER_REALM,
    });
  }

  await kc.auth({
    username: process.env.KEYCLOAK_ADMIN_USERNAME!,
    password: process.env.KEYCLOAK_ADMIN_PASSWORD!,
    grantType: "password",
    clientId: process.env.KEYCLOAK_ADMIN_CLIENTID!,
  });

  return kc;
}

export async function createKeycloakRealm(realmName: string, displayName?: string) {
  const kc = await getKeycloakAdmin();

  // Verifica se realm já existe kkk
  const existingRealms = await kc.realms.find();
  if (existingRealms.some((r: any) => r.realm === realmName)) {
    throw new Error(`Realm "${realmName}" já existe.`);
  }

  // Cria realm
  await kc.realms.create({
    realm: realmName,
    enabled: true,
    displayName: displayName || realmName,
    sslRequired: "external",
    registrationAllowed: true,
    loginWithEmailAllowed: true,
  });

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

  // Verifica se client já existe
  const existing = await kc.clients.find({ realm, clientId });
  if (existing.length > 0) {
    return existing[0];
  }

  // Cria client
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

  return kc.clients.findOne({
    id: newClient.id!,
    realm,
  });
}