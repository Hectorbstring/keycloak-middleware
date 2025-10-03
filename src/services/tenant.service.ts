import prisma from '../database/index.js';
import { createKeycloakClient } from "../api/keycloak.api.js";
import { v4 as uuidv4 } from "uuid";
import dotenv from 'dotenv';
import { Prisma } from '@prisma/client';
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
  required_products: string[];
}) {
  const tenantBusinessId = uuidv4(); // business-facing ID
  const clientId = uuidv4();
  const combinedReference = `${tenantBusinessId}_${data.thirdPartyReference}`;

  try {
    // 1. Check uniqueness
    const existingTenant = await prisma.tenant.findFirst({
      where: {
        OR: [
          { email: data.email },
          { domain: data.domain },
          { thirdPartyReference: combinedReference }
        ]
      }
    });

    if (existingTenant) {
      throw new Error('Tenant with similar unique attributes already exists');
    }

    // 2. Create Keycloak client first
    const client = await createKeycloakClient({
      realm: process.env.KEYCLOAK_MASTER_REALM!,
      clientId,
      clientSecret: data.clientSecretHash,
      name: data.legalName,
      tenantId: tenantBusinessId,
    });

    // 3. Save tenant in DB (PK id is Int, business ID is tenantId string)
    const saveTenant = await prisma.tenant.create({
      data: {
        tenantId: tenantBusinessId,
        shortName: data.shortName,
        legalName: data.legalName,
        domain: data.domain,
        email: data.email,
        contact: data.contact,
        country: data.country,
        taxID: data.taxID,
        clientSecretHash: data.clientSecretHash,
        createdBy: data.createdBy,
        clientId: client.clientId!,
        thirdPartyReference: combinedReference,
      },
    });

    // 4. Handle required products
    const required_products = data.required_products;

    try {
      if (!Array.isArray(required_products) || required_products.length === 0) {
        throw new Error('required_products must be a non-empty array');
      }

      // Get products by *name* (business field)
      const products = await prisma.product.findMany({
        where: { name: { in: required_products } },
        select: { id: true, name: true }
      });

      // Check missing ones
      const foundNames = new Set(products.map(p => p.name));
      const missingProducts = required_products.filter(name => !foundNames.has(name));

      if (missingProducts.length > 0) {
        throw new Error(`Products not found: ${missingProducts.join(', ')}`);
      }

      // Transaction: clear then insert new relationships
      await prisma.$transaction([
        prisma.tenantProduct.deleteMany({
          where: { tenantId: saveTenant.id }, // Int FK
        }),
        ...products.map(product =>
          prisma.tenantProduct.create({
            data: {
              tenantId: saveTenant.id,   // Int FK
              productId: product.id,     // Int FK
              enabled: true,
            },
          })
        )
      ]);
    } catch (error) {
      console.error('Error in createTenantProducts:', {
        error: error instanceof Error ? error.message : String(error),
        tenantId: tenantBusinessId,
        required_products
      });
      throw error;
    }

    return { saveTenant };

  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const constraint = error.meta?.target;
        throw new Error(`Unique constraint violation on ${constraint}`);
      }
    }

    throw new Error(`Failed to create tenant: ${error instanceof Error ? error.message : String(error)}`);
  }
}
export async function retrieveTenant(tenantBusinessId: string) {
  const t = await prisma.tenant.findFirst({
    where: { tenantId: tenantBusinessId }, // business ID
  });

  if (!t) throw new Error("Tenant not found");
  return t;
}
