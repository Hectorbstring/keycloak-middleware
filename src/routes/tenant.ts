import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../middleware/authMiddleware';
import { createTenant } from '../services/tenant.service';
import { createTenantSchema } from '../validations/tenant.validation';

export default async function tenantRoutes(app: FastifyInstance) {
  app.post('/api/tenants', { preHandler: authMiddleware }, async (request, reply) => {
    const user = (request as any).user;

    if (user.role !== 'admin') {
      return reply.status(403).send({ error: 'Apenas administradores podem criar tenants' });
    }

    try {
      // ✅ Validação com Zod
      const body = createTenantSchema.parse(request.body);

      const result = await createTenant(body.shortName, body.legalName, body.domain);
      return reply.send(result);
    } catch (error: any) {
      // Se for erro de validação do Zod
      if (error.name === 'ZodError') {
        return reply.status(400).send({
          error: 'Dados inválidos',
          issues: error.errors,
        });
      }

      return reply.status(500).send({ error: 'Erro ao criar tenant' });
    }
  });
}
