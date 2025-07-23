import prisma from '../database/index.js';
import { createKeycloakClient } from "../api/keycloak.api.js";
import { v4 as uuidv4 } from "uuid";
import dotenv from 'dotenv';
dotenv.config();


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
  thirdPartyReference: string;
}) {
  const tenantId = uuidv4();
  const clientId = uuidv4(); // nome único para client no Keycloak
  const clientSecret = data.clientSecretHash;
  data.thirdPartyReference= tenantId+"_"+data.thirdPartyReference;

  try {
    // Cria client no Keycloak
    const client = await createKeycloakClient({
      realm: process.env.KEYCLOAK_MASTER_REALM!, // todos os tenants no mesmo realm
      clientId,
      clientSecret,
      name: data.legalName,
      tenantId,
    });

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
        clientId: client.clientId!, // grava clientId retornado do Keycloak
        thirdPartyReference: data.thirdPartyReference,
      },
    });

    return { saveTenant};
  } catch (error) {
    throw new Error(`Erro ao criar tenant/client: ${error}`);
  }
}





export async function retrieveTenant(tenantId: string) {
  const t = await prisma.tenant.findUnique({
    where: { tenantId }
    // include: { apiKeys: { select: { status: true, createdAt: true, revokedAt: true } } }
  });
  if (!t) throw new Error("Tenant not found");
  return t;
}
