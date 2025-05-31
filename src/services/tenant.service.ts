import { createKeycloakClient } from "../api/keycloak.api";
import prisma from "../database";
import { v4 as uuidv4 } from "uuid";

async function createTenant(name: string, domain: string, realm: string) {
  const clientId = `client_${uuidv4()}`;
  const tenantName = name;
  const tenantId = `tenant_${uuidv4()}`;

  const client = await createKeycloakClient({ tenantId, clientId });

  if (!client) {
    throw new Error("Failed to Tenant!");
  }
  if (!client.secret) {
    client.secret = "secret"
  }

  const saveTenant = await prisma.tenant.create({
    data: {
      tenantId,
      name: tenantName,
      domain,
      clientId,
      clientSecret: client.secret || "secret"
    },
  });

  return { saveTenant };
}

/*async function createClientForTenant(tenantId: string) {
  const clientId = uuidv4();

  const client = await createKeycloakClient({ clientId, tenantId });

  console.log("Client details in CreateTenant:", client);

  const { apikey } = await generateApiKeyForTenant(tenantId, client.secret);

  return { client, apikey };
}*/

async function retrieveTenant(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: {
      tenantId,
    },
    include: {
      apiKeys: {
        omit: {
          salt: true,
          id: true,
        },
      },
    },
  });

  if (!tenant) {
    throw new Error("Tenant not found");
  }

  return tenant;
}

export {
  createTenant,
  retrieveTenant
};
