import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { loginSchema, registerSchema } from '@collabflow/shared';
import type { AuthPayload } from '@collabflow/types';
import { authService } from '../services/auth.service.js';
import { getErrorMessage } from './utils.js';

function signAuthPayload(
  fastify: FastifyInstance,
  user: AuthPayload['user']
): AuthPayload {
  const token = fastify.jwt.sign({ userId: user.id, email: user.email, name: user.name });
  return { token, user };
}

export async function authRoutes(fastify: FastifyInstance) {
  // POST /api/auth/register
  fastify.post('/api/auth/register', async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);
      const user = await authService.register(body.name, body.email, body.password);
      return reply.status(201).send({ success: true, data: signAuthPayload(fastify, user) });
    } catch (error: unknown) {
      const status =
        error instanceof ZodError
          ? 400
          : error instanceof Error && error.message === 'Email already registered'
            ? 409
            : 500;
      return reply.status(status).send({ success: false, error: getErrorMessage(error, 'Registration failed') });
    }
  });

  // POST /api/auth/login
  fastify.post('/api/auth/login', async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      const user = await authService.login(body.email, body.password);
      return reply.send({ success: true, data: signAuthPayload(fastify, user) });
    } catch (error: unknown) {
      const status = error instanceof ZodError ? 400 : 401;
      return reply.status(status).send({ success: false, error: getErrorMessage(error, 'Login failed') });
    }
  });

  // GET /api/auth/me
  fastify.get('/api/auth/me', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const user = await authService.getUserById(request.user.userId);
    if (!user) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }
    return reply.send({ success: true, data: user });
  });
}
