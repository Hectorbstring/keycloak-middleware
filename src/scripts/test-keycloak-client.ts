
const { createKeycloakClient } = require("../api/keycloak.api");

async function testCreateClient() {
  const tenantId = "tenant001";
  const clientId = "app-client-tenant001";

  try {
    const result = await createKeycloakClient({ tenantId, clientId });
    console.log("✅ Cliente criado ou recuperado com sucesso:");
    console.log(result);
  } catch (err) {
    console.error("❌ Erro ao criar cliente:", err);
  }
}

testCreateClient();
