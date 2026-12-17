import type { FastifyInstance } from 'fastify';
import { workspaceService } from '../services/workspace.service.js';

export async function workspaceRoutes(fastify: FastifyInstance) {
  const auth = { preHandler: [fastify.authenticate] };

  // GET /api/workspaces
  fastify.get('/api/workspaces', auth, async (request, reply) => {
    const workspaces = await workspaceService.listForUser(request.user.userId);
    return reply.send({ success: true, data: workspaces });
  });
}
