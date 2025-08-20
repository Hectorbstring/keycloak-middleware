import { FastifyInstance } from "fastify";
import { authDevMiddleware, authMiddleware } from "../middleware/auth.middleware.js";
import { authorizeAdmin } from "../middleware/authorizeAdmin.middleware.js";
import { createCredential, createProduct, createProductFeature, deleteProductFeature, getCredential, getProduct, getProductFeature, listCredentials, listProductFeatures, revokeCredential, updateCredential, updateProductFeature } from "../services/product.service.js";
import { authorizeTenantAdmin } from "../middleware/authorizeAdmin.js";

export default async function productRoutes(app: FastifyInstance){
    app.post("/products",
         { preHandler: [authDevMiddleware, authorizeAdmin] }, 
         async (req, reply) => {
    const {name, label}=req.body;
    const savedProduct= await createProduct({name, label});
    return reply.status(201).send(savedProduct);
    });

    app.get("/products/:productId",
        { preHandler: [authDevMiddleware, authorizeAdmin] },
        async (req, reply) => {
        const { productId } = req.params as { productId: string };
    const product= await getProduct(productId);
    return reply.status(201).send(product);
    } );

    app.delete("/product/:productId/credentials/:credentialId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { tenantId, credentialId } = req.params as { 
            tenantId: string; 
            credentialId: string 
        };
        const revoked = await revokeCredential(tenantId, credentialId);
        reply.send(revoked);
    }
);

app.get("/product/:tenantId/:productId/credentials/:credentialId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { tenantId, credentialId } = req.params as { 
            tenantId: string; 
            credentialId: string 
        };
        const credential = await getCredential(tenantId, credentialId);
        reply.send(credential);
    }
);

app.post("/product/:tenantId/:productId/credentials", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { tenantId, productId } = req.params as { 
            tenantId: string; 
            productId: string 
        };
        const credentialData = req.body as {
            keyType: string;
            keyValue: string;
            description?: string;
            validFrom?: Date;
            validTo?: Date;
        };
        
        const credential = await createCredential(tenantId, productId, credentialData);
        reply.send(credential);
    }
);

app.put("/product/:tenantId/:productId/credentials/:credentialId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { tenantId, credentialId } = req.params as { 
            tenantId: string; 
            credentialId: string 
        };
        const updateData = req.body as {
            keyType?: string;
            keyValue?: string;
            description?: string;
            validFrom?: Date;
            validTo?: Date;
            isActive?: boolean;
        };
        
        const updatedCredential = await updateCredential(tenantId, credentialId, updateData);
        reply.send(updatedCredential);
    }
);

app.get("/product/:tenantId/:productId/credentials", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { tenantId, productId } = req.params as { 
            tenantId: string; 
            productId: string 
        };
        const credentials = await listCredentials(tenantId, productId);
        reply.send(credentials);
    }
);

app.get("/product/:productId/features/:featureId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { productId, featureId } = req.params as { 
            productId: string; 
            featureId: string 
        };
        const feature = await getProductFeature(productId, featureId);
        reply.send(feature);
    }
);

app.get("/product/:productId/features", 
    { preHandler: [authMiddleware] },
    async (req, reply) => {
        const { productId } = req.params as { productId: string };
        const features = await listProductFeatures(productId);
        reply.send(features);
    }
);

app.post("/product/:productId/features", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { productId } = req.params as { productId: string };
        const featureData = req.body as {
            code: string;
            name: string;
        };
        
        const feature = await createProductFeature(productId, featureData);
        reply.send(feature);
    }
);

app.put("/product/:productId/features/:featureId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { productId, featureId } = req.params as { 
            productId: string; 
            featureId: string 
        };
        const updateData = req.body as {
            code?: string;
            name?: string;
        };
        
        const updatedFeature = await updateProductFeature(productId, featureId, updateData);
        reply.send(updatedFeature);
    }
);

app.delete("/product/:productId/features/:featureId", 
    { preHandler: [authMiddleware, authorizeTenantAdmin] },
    async (req, reply) => {
        const { productId, featureId } = req.params as { 
            productId: string; 
            featureId: string 
        };
        const deleted = await deleteProductFeature(productId, featureId);
        reply.send(deleted);
    }
);

}