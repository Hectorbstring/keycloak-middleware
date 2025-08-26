// src/reset-tenant-db-full.ts
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient({
  datasources: { db: { url: "mongodb+srv://vitiliomartins2003:palavrapasse@verifyidx.lhvn8.mongodb.net/tenant_db?retryWrites=true&w=majority&appName=keycloak-middleware" } }
});


async function resetTenantDatabase() {
  console.log("🧹 Iniciando reset completo do tenant_db...");

  // 1️⃣ Apagar coleções dependentes primeiro
  await prisma.tenantProductCredential.deleteMany({});
  await prisma.tenantProduct.deleteMany({});
  await prisma.apiKey.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.tenant.deleteMany({});
  await prisma.productFeature.deleteMany({});
  await prisma.product.deleteMany({});

  console.log("🧹 Todas as coleções apagadas com sucesso.");

  console.log("✨ Criando dados iniciais...");
}
resetTenantDatabase()
  .catch(err => {
    console.error("❌ Erro ao resetar o banco:", err);
  })
  .finally(() => prisma.$disconnect());