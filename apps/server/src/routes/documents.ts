import type { FastifyInstance } from 'fastify';
import { createDocumentSchema, updateDocumentSchema } from '@collabflow/shared';
import { documentService } from '../services/document.service.js';
import { workspaceService } from '../services/workspace.service.js';
import { getErrorMessage } from './utils.js';

export async function documentRoutes(fastify: FastifyInstance) {
  const auth = { preHandler: [fastify.authenticate] };

  // GET /api/documents?workspaceId=xxx
  fastify.get('/api/documents', auth, async (request, reply) => {
    const userId = request.user.userId;
    const { workspaceId } = request.query as { workspaceId?: string };

    if (workspaceId) {
      const allowed = await workspaceService.isMember(userId, workspaceId);
      if (!allowed) {
        return reply.status(403).send({ success: false, error: 'Not a member of this workspace' });
      }
      const docs = await documentService.getAll(workspaceId);
      return reply.send({ success: true, data: docs });
    }

    const workspace = await workspaceService.getDefaultForUser(userId);
    if (!workspace) {
      return reply.send({ success: true, data: [] });
    }
    const docs = await documentService.getAll(workspace.id);
    return reply.send({ success: true, data: docs });
  });

  // GET /api/documents/:id
  fastify.get('/api/documents/:id', auth, async (request, reply) => {
    const { id } = request.params as { id: string };
    const workspaceId = await documentService.getWorkspaceId(id);
    if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
      return reply.status(404).send({ success: false, error: 'Document not found' });
    }
    const doc = await documentService.getById(id);
    if (!doc) {
      return reply.status(404).send({ success: false, error: 'Document not found' });
    }
    return reply.send({ success: true, data: doc });
  });

  // POST /api/documents
  fastify.post('/api/documents', auth, async (request, reply) => {
    try {
      const body = createDocumentSchema.parse(request.body);
      const allowed = await workspaceService.isMember(request.user.userId, body.workspaceId);
      if (!allowed) {
        return reply.status(403).send({ success: false, error: 'Not a member of this workspace' });
      }
      const doc = await documentService.create(body, request.user.userId);
      return reply.status(201).send({ success: true, data: doc });
    } catch (error: unknown) {
      return reply.status(400).send({ success: false, error: getErrorMessage(error, 'Failed to create document') });
    }
  });

  // PATCH /api/documents/:id
  fastify.patch('/api/documents/:id', auth, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const workspaceId = await documentService.getWorkspaceId(id);
      if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
        return reply.status(404).send({ success: false, error: 'Document not found' });
      }
      const body = updateDocumentSchema.parse(request.body);
      const doc = await documentService.update(id, body);
      if (!doc) {
        return reply.status(404).send({ success: false, error: 'Document not found' });
      }
      return reply.send({ success: true, data: doc });
    } catch (error: unknown) {
      return reply.status(400).send({ success: false, error: getErrorMessage(error, 'Failed to update document') });
    }
  });

  // DELETE /api/documents/:id
  fastify.delete('/api/documents/:id', auth, async (request, reply) => {
    const { id } = request.params as { id: string };
    const workspaceId = await documentService.getWorkspaceId(id);
    if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
      return reply.status(404).send({ success: false, error: 'Document not found' });
    }
    const deleted = await documentService.delete(id);
    if (!deleted) {
      return reply.status(404).send({ success: false, error: 'Document not found' });
    }
    return reply.send({ success: true, message: 'Document deleted' });
  });
}
