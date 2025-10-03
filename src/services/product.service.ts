import { Product, Tenant } from '@prisma/client';
import prisma from '../database/index.js';
import logger from '../utils/logger.js';

//
// PRODUCT
//
export async function createProduct(data: {
  name: string;
  label: string;
}) {
  const savedProduct = await prisma.product.create({
    data: {
      name: data.name,
      label: data.label
    }
  });
  return { savedProduct };
}

export async function getProduct(productBusinessId: string) {
  // business ID is productId (uuid string)
  return await prisma.product.findUnique({
    where: { productId: productBusinessId }
  });
}

//
// TENANT PRODUCT CREDENTIALS
//
export async function revokeCredential(
  tenantPk: number,    // Int PK
  credentialPk: number // Int PK
) {
  const credential = await prisma.tenantProductCredential.findFirst({
    where: {
      tenantId: tenantPk,
      id: credentialPk,
      isActive: true
    }
  });

  if (credential) {
    await prisma.tenantProductCredential.update({
      where: { id: credentialPk },
      data: {
        isActive: false,
        updatedAt: new Date()
      }
    });
    return true;
  } else {
    logger.info(`Credential ${credentialPk} not found or already inactive`);
    return false;
  }
}

export async function getCredential(
  tenantPk: number,
  credentialPk: number
) {
  return await prisma.tenantProductCredential.findFirst({
    where: {
      tenantId: tenantPk,
      id: credentialPk,
      isActive: true
    },
    include: {
      tenant: true,
      product: true
    }
  });
}

export async function createCredential(
  tenantPk: number,
  productPk: number,
  data: {
    keyType: string;
    keyValue: string;
    description?: string;
    validFrom?: Date;
    validTo?: Date;
  }
) {
  return await prisma.tenantProductCredential.create({
    data: {
      tenantId: tenantPk,
      productId: productPk,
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
  tenantPk: number,
  credentialPk: number,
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
      tenantId: tenantPk,
      id: credentialPk
    }
  });

  if (!existingCredential) {
    logger.info(`Credential ${credentialPk} not found`);
    return null;
  }

  return await prisma.tenantProductCredential.update({
    where: { id: credentialPk },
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
  tenantPk: number,
  productPk: number
) {
  return await prisma.tenantProductCredential.findMany({
    where: {
      tenantId: tenantPk,
      productId: productPk,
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

//
// PRODUCT FEATURES
//
export async function getProductFeature(
  productPk: number,
  featurePk: number
) {
  return await prisma.productFeature.findFirst({
    where: {
      productId: productPk,
      id: featurePk
    },
    include: {
      product: true
    }
  });
}

export async function listProductFeatures(productPk: number) {
  return await prisma.productFeature.findMany({
    where: {
      productId: productPk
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
  productPk: number,
  data: {
    code: string;
    name: string;
  }
) {
  return await prisma.productFeature.create({
    data: {
      productId: productPk,
      code: data.code,
      name: data.name
    },
    include: {
      product: true
    }
  });
}

export async function updateProductFeature(
  productPk: number,
  featurePk: number,
  data: {
    code?: string;
    name?: string;
  }
) {
  const existingFeature = await prisma.productFeature.findFirst({
    where: {
      productId: productPk,
      id: featurePk
    }
  });

  if (!existingFeature) {
    logger.info(`Product feature ${featurePk} not found`);
    return null;
  }

  return await prisma.productFeature.update({
    where: { id: featurePk },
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
  productPk: number,
  featurePk: number
) {
  const feature = await prisma.productFeature.findFirst({
    where: {
      productId: productPk,
      id: featurePk
    }
  });

  if (feature) {
    await prisma.productFeature.delete({
      where: { id: featurePk }
    });
    return true;
  } else {
    logger.info(`Product feature ${featurePk} not found`);
    return false;
  }
}
