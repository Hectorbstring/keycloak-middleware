import fastify from "fastify";
import cors from "@fastify/cors";
import tenantRoutes from "./routes/tenant.routes.js";
import authRoutes from "./routes/auth.routes.js";
import { verifyRoutes } from "./routes/verify.backend.route.js";
import logger from './utils/logger.js';
import { registerErrorHandler } from "./utils/error_handler.js";
import productRoutes from "./routes/product.routes.js";
// import swagger from "./docs/swagger.js"; // ou "./docs/swagger.ts"



export const app = fastify({ 
  logger,
  ignoreTrailingSlash: true
});

// Register plugins with error handling
async function startServer() {
  try {
    await app.register(cors, { 
      origin: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE']
    });
    await app.register(verifyRoutes);
    await app.register(authRoutes);
    await app.register(tenantRoutes);
    await app.register(productRoutes);
    // await app.register(swagger);

    await app.listen({ 
      port: 3355, 
      host: '0.0.0.0'
    });
    
    console.log(`Server running at http://localhost:3355`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

startServer();