import { createKeycloakClient } from "../api/keycloak.api";
import prisma from "../database";
import { v4 as uuidv4 } from "uuid";

/**
 * Cria um novo tenant com dados completos.
 */
async function createTenant(
  shortName: string,
  domain: string,
  legalName: string,
  email: string,
  contact: string,
  country: string,
  taxID: string,
  clientSecretHash: string
) {
  const clientId = `client_${uuidv4()}`;
  const tenantId = `tenant_${uuidv4()}`;

  // Cria o cliente no Keycloak
  const client = await createKeycloakClient({ tenantId, clientId });

  if (!client) {
    throw new Error("Falha ao criar o cliente no Keycloak");
  }

const saveTenant = await prisma.tenant.create({
  data: {
    tenantId,
    shortName,
    legalName,
    domain,
    email,              // novo campo email
    contact,            // array de contatos (string[])
    country,            // código país no formato "xx"
    taxID,              // novo campo taxID
    clientId,
    clientSecret: clientSecretHash,  // já com hash do segredo
    addressDetails: "",  // pode ser string vazia ou dado real
    legalRegistrationID: "", // se tiver, pode passar aqui
    postalCode: "",      // se usar postalCode, pode incluir também
  },
});


  console.log("✅ Tenant criado com sucesso:", tenantId);

  return { saveTenant };
}

/**
 * Retorna as informações do tenant, incluindo API keys (sem dados sensíveis).
 */
async function retrieveTenant(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { tenantId },
    include: {
      apiKeys: {
        select: {
          hashedKey: true,
          createdAt: true,
          revokedAt: true,
          status: true,
        },
      },
    },
  });

  if (!tenant) throw new Error("Tenant não encontrado");

  return tenant;
}


export {
  createTenant,
  retrieveTenant,
};
