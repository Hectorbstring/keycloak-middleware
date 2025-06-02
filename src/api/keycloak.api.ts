import KeycloakAdminClient from "@keycloak/keycloak-admin-client";
import dotenv from "dotenv";

dotenv.config();

const KEYCLOAK = {
  url: process.env.KEYCLOAK_URI || "",
  realm: process.env.KEYCLOAK_MASTER_REALM || "",
  clientId: process.env.KEYCLOAK_ADMIN_CLIENTID || "",
  username: process.env.KEYCLOAK_ADMIN_USERNAME || "",
  password: process.env.KEYCLOAK_ADMIN_PASSWORD || "",
  clientsRealm: process.env.KEYCLOAK_CLIENTS_REALM || "verifyidx",
};

const keycloakAdmin = new KeycloakAdminClient({
  baseUrl: `${process.env.KEYCLOAK_URI}`,
  realmName: `${process.env.KEYCLOAK_MASTER_REALM}`,
});

console.log("Keycloak config:", KEYCLOAK);

async function createKeycloakClient({
  tenantId,
  clientId,
}: {
  tenantId: string;
  clientId: string;
}) {
  try {
    await keycloakAdmin.auth({
      username: KEYCLOAK.username,
      password: KEYCLOAK.password,
      grantType: "password",
      clientId: KEYCLOAK.clientId,
    });

    const newClient = await keycloakAdmin.clients.create({
      realm: KEYCLOAK.clientsRealm,
      clientId: clientId,
      enabled: true,
      publicClient: true,
      protocolMappers: [
        {
          name: "tenantId",
          protocol: "openid-connect",
          protocolMapper: "oidc-usermodel-attribute-mapper",
          config: {
            "user.attribute": tenantId,
            "claim.name": "tenantId",
            "jsonType.label": "String",
            "id.token.claim": "true",
            "access.token.claim": "true",
          },
        },
      ],
    });

    console.log(
      "Client created successfully with tenantId mapper and UUID clientId:",
      newClient
    );

    const client = await keycloakAdmin.clients.findOne({
      id: newClient.id,
      realm: KEYCLOAK.clientsRealm,
    });
    console.log("Client details in createClient:", client);
    return client;
  } catch (error) {
    console.error("Error creating Keycloak client:", error);
    throw error;
  }
}

export { createKeycloakClient };
