import prisma from '../database/index.js';
import { createKeycloakRealm } from "../api/keycloak.api";
import { v4 as uuidv4 } from "uuid";

export async function createTenant(data: {
  shortName: string;
  legalName: string;
  domain: string;
  email: string;
  contact: string;
  country: string;
  taxID: string;
  clientSecretHash: string;
  createdBy: string;
}) {
  const tenantId = uuidv4();

  // Cria tenant no banco
  const saveTenant = await prisma.tenant.create({
    data: {
      tenantId,
      shortName: data.shortName,
      legalName: data.legalName,
      domain: data.domain,
      email: data.email,
      contact: data.contact,
      country: data.country,
      taxID: data.taxID,
      clientSecretHash: data.clientSecretHash,
      createdBy: data.createdBy,
    },
  });

  // Cria realm no Keycloak
  try {
    await createKeycloakRealm(data.shortName, data.legalName);
  } catch (error) {
    // Em caso de erro, opcional: apaga o tenant criado para manter consistência
    await prisma.tenant.delete({ where: { tenantId } });
    throw error;
  }

  return { saveTenant, tenantId };
}




export async function retrieveTenant(tenantId: string) {
  const t = await prisma.tenant.findUnique({
    where: { tenantId },
    include: { apiKeys: { select: { id: true, status: true, createdAt: true, revokedAt: true } } }
  });
  if (!t) throw new Error("Tenant not found");
  return t;
}
