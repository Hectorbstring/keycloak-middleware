import { FastifyInstance } from 'fastify';
import prisma from '../database';
import { generateToken, comparePasswords } from '../utils/auth';

export default async function authRoutes(app: FastifyInstance) {
  app.post('/api/login', async (request, reply) => {
    const { email, password } = request.body as { email: string, password: string };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return reply.status(401).send({ error: 'Usuário não encontrado' });

    const isValid = await comparePasswords(password, user.password);
    if (!isValid) return reply.status(401).send({ error: 'Senha inválida' });

    const token = generateToken({ userId: user.id, tenantId: user.tenantId, role: user.role });

    return reply.send({ token });
  });
}
