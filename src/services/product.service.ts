import { Product, Tenant } from '@prisma/client';
import prisma from '../database/index.js';
import logger from '../utils/logger.js';

export async function createProduct(data: {
     name: string, 
     label: string, 
}){

    const savedProduct = await prisma.product.create({
      data: 
        {
          name: data.name, label:data.label
        }
});
console.log("...")
return {savedProduct}


}

export async function  getProduct(productId: string) {
    return await prisma.product.findUnique({
    where: { productId }
  });
}


export async function revokeCredential(
    tenantId: string,
    credentialId: string
) {
    const credential = await prisma.tenantProductCredential.findFirst({
        where: {
            tenantId,
            id: credentialId,
            isActive: true
        }
    });

    if (credential) {
        await prisma.tenantProductCredential.update({
            where: { id: credentialId },
            data: {
                isActive: false,
                updatedAt: new Date()
            }
        });
        return true;
    } else {
        logger.info(`Credential ${credentialId} not found or already inactive`);
        return false;
    }
}

export async function getCredential(
    tenantId: string,
    credentialId: string
){
    return await prisma.tenantProductCredential.findFirst({
        where: {
            tenantId,
            id: credentialId,
            isActive: true
        },
        include: {
            tenant: true,
            product: true
        }
    });
}

export async function createCredential(
    tenantId: string,
    productId: string,
    data: {
        keyType: string;
        keyValue: string;
        description?: string;
        validFrom?: Date;
        validTo?: Date;
    }
){
    return await prisma.tenantProductCredential.create({
        data: {
            tenantId,
            productId,
            keyType: data.keyType,
            keyValue: data.keyValue,
            description: data.description,
            validFrom: data.validFrom,
            validTo: data.validTo,
            isActive: true
        },
        include: {
            tenant: true,
            product: true
        }
    });
}

export async function updateCredential(
    tenantId: string,
    credentialId: string,
    data: {
        keyType?: string;
        keyValue?: string;
        description?: string;
        validFrom?: Date;
        validTo?: Date;
        isActive?: boolean;
    }
) {
    const existingCredential = await prisma.tenantProductCredential.findFirst({
        where: {
            tenantId,
            id: credentialId
        }
    });

    if (!existingCredential) {
        logger.info(`Credential ${credentialId} not found`);
        return null;
    }

    return await prisma.tenantProductCredential.update({
        where: { id: credentialId },
        data: {
            keyType: data.keyType,
            keyValue: data.keyValue,
            description: data.description,
            validFrom: data.validFrom,
            validTo: data.validTo,
            isActive: data.isActive,
            updatedAt: new Date()
        },
        include: {
            tenant: true,
            product: true
        }
    });
}

export async function listCredentials(
    tenantId: string,
    productId: string
) {
    return await prisma.tenantProductCredential.findMany({
        where: {
            tenantId,
            productId,
            isActive: true
        },
        include: {
            tenant: true,
            product: true
        },
        orderBy: {
            createdAt: 'desc'
        }
    });
}

export async function getProductFeature(
    productId: string,
    featureId: string
): Promise<ProductFeature | null> {
    return await prisma.productFeature.findFirst({
        where: {
            productId,
            id: featureId
        },
        include: {
            product: true
        }
    });
}

export async function listProductFeatures(
    productId: string
): Promise<ProductFeature[]> {
    return await prisma.productFeature.findMany({
        where: {
            productId
        },
        include: {
            product: true
        },
        orderBy: {
            name: 'asc'
        }
    });
}

export async function createProductFeature(
    productId: string,
    data: {
        code: string;
        name: string;
    }
): Promise<ProductFeature> {
    return await prisma.productFeature.create({
        data: {
            productId,
            code: data.code,
            name: data.name
        },
        include: {
            product: true
        }
    });
}

export async function updateProductFeature(
    productId: string,
    featureId: string,
    data: {
        code?: string;
        name?: string;
    }
): Promise<ProductFeature | null> {
    const existingFeature = await prisma.productFeature.findFirst({
        where: {
            productId,
            id: featureId
        }
    });

    if (!existingFeature) {
        logger.info(`Product feature ${featureId} not found`);
        return null;
    }

    return await prisma.productFeature.update({
        where: { id: featureId },
        data: {
            code: data.code,
            name: data.name
        },
        include: {
            product: true
        }
    });
}

export async function deleteProductFeature(
    productId: string,
    featureId: string
): Promise<boolean> {
    const feature = await prisma.productFeature.findFirst({
        where: {
            productId,
            id: featureId
        }
    });

    if (feature) {
        await prisma.productFeature.delete({
            where: { id: featureId }
        });
        return true;
    } else {
        logger.info(`Product feature ${featureId} not found`);
        return false;
    }
}

interface ProductFeature {
    id: string;
    productId: string;
    code: string;
    name: string;
    product?: Product;
}

interface TenantProductCredential {
    id: string;
    tenantId: string;
    productId: string;
    keyType: string;
    keyValue: string;
    description?: string;
    validFrom?: Date;
    validTo?: Date;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    tenant?: Tenant;
    product?: Product;
}