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
  const tenantId = uuidv4();
  const clientId = uuidv4();
  const combinedReference = `${tenantId}_${data.thirdPartyReference}`;

  try {
    // Verify if tenant with same unique fields already exists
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

    // Create Keycloak client first (external service)
    const client = await createKeycloakClient({
      realm: process.env.KEYCLOAK_MASTER_REALM!,
      clientId,
      clientSecret: data.clientSecretHash,
      name: data.legalName,
      tenantId,
    });

    // Create tenant in database
    const saveTenant = await prisma.tenant.create({
      data: {
        tenantId,  // Explicitly include tenantId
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
    const required_products = data.required_products;

try {
  // 1. Validate input
  if (!Array.isArray(required_products) || required_products.length === 0) {
    throw new Error('required_products must be a non-empty array');
  }

  // 2. Get product IDs - ensure we only get products with valid IDs
  const products = await prisma.product.findMany({
    where: {
      name: { in: required_products },
    },
    select: {
      id: true,
      name: true
    }
  });

  // 3. Verify all products were found
  const foundNames = new Set(products.map(p => p.name));
  const missingProducts = required_products.filter(name => !foundNames.has(name));

  if (missingProducts.length > 0) {
    throw new Error(`Products not found: ${missingProducts.join(', ')}`);
  }

  // 4. Create relationships in transaction
  await prisma.$transaction([
    // First clear any existing relationships for this tenant
    prisma.tenantProduct.deleteMany({
      where: { tenantId }
    }),
    // Then create all new relationships
    ...products.map(product =>
      prisma.tenantProduct.create({
        data: {
          tenantId: saveTenant.id,
          productId: product.id, // This will be ObjectId in MongoDB
          enabled: true
        }
      })
    )
  ]);

} catch (error) {
  console.error('Error in createTenantProducts:', {
    error: error.message,
    stack: error.stack,
    tenantId,
    required_products
  });
  throw error;
}
    return { saveTenant};
    
  } catch (error) {
    // Handle specific Prisma errors
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const constraint = error.meta?.target;
        throw new Error(`Unique constraint violation on ${constraint}`);
      }
    }
    
    // Rethrow other errors
    throw new Error(`Failed to create tenant: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function retrieveTenant(tenantId: string) {
  const t = await prisma.tenant.findFirst({
    where: { tenantId }
    // include: { apiKeys: { select: { status: true, createdAt: true, revokedAt: true } } }
  });
  if (!t) throw new Error("Tenant not found");
  return t;
}