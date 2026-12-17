import type { FastifyInstance } from 'fastify';
import { createTaskSchema, updateTaskSchema, moveTaskSchema } from '@collabflow/shared';
import { boardService } from '../services/board.service.js';
import { workspaceService } from '../services/workspace.service.js';
import { getErrorMessage } from './utils.js';

export async function boardRoutes(fastify: FastifyInstance) {
  const auth = { preHandler: [fastify.authenticate] };

  // GET /api/boards?workspaceId=xxx
  fastify.get('/api/boards', auth, async (request, reply) => {
    const userId = request.user.userId;
    const { workspaceId } = request.query as { workspaceId?: string };

    if (workspaceId) {
      const allowed = await workspaceService.isMember(userId, workspaceId);
      if (!allowed) {
        return reply.status(403).send({ success: false, error: 'Not a member of this workspace' });
      }
      const boards = await boardService.getAll(workspaceId);
      return reply.send({ success: true, data: boards });
    }

    const workspace = await workspaceService.getDefaultForUser(userId);
    if (!workspace) {
      return reply.send({ success: true, data: [] });
    }
    const boards = await boardService.getAll(workspace.id);
    return reply.send({ success: true, data: boards });
  });

  // GET /api/boards/:id
  fastify.get('/api/boards/:id', auth, async (request, reply) => {
    const { id } = request.params as { id: string };
    const workspaceId = await boardService.getWorkspaceIdForBoard(id);
    if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
      return reply.status(404).send({ success: false, error: 'Board not found' });
    }
    const board = await boardService.getById(id);
    if (!board) {
      return reply.status(404).send({ success: false, error: 'Board not found' });
    }
    return reply.send({ success: true, data: board });
  });

  // POST /api/tasks
  fastify.post('/api/tasks', auth, async (request, reply) => {
    try {
      const body = createTaskSchema.parse(request.body);
      const workspaceId = await boardService.getWorkspaceIdForBoard(body.boardId);
      if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
        return reply.status(404).send({ success: false, error: 'Board not found' });
      }
      const task = await boardService.createTask(body);
      return reply.status(201).send({ success: true, data: task });
    } catch (error: unknown) {
      return reply.status(400).send({ success: false, error: getErrorMessage(error, 'Failed to create task') });
    }
  });

  // PATCH /api/tasks/:id
  fastify.patch('/api/tasks/:id', auth, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const workspaceId = await boardService.getWorkspaceIdForTask(id);
      if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
        return reply.status(404).send({ success: false, error: 'Task not found' });
      }
      const body = updateTaskSchema.parse(request.body);
      const task = await boardService.updateTask(id, body);
      if (!task) {
        return reply.status(404).send({ success: false, error: 'Task not found' });
      }
      return reply.send({ success: true, data: task });
    } catch (error: unknown) {
      return reply.status(400).send({ success: false, error: getErrorMessage(error, 'Failed to update task') });
    }
  });

  // POST /api/tasks/move
  fastify.post('/api/tasks/move', auth, async (request, reply) => {
    try {
      const body = moveTaskSchema.parse(request.body);
      const workspaceId = await boardService.getWorkspaceIdForTask(body.taskId);
      if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
        return reply.status(404).send({ success: false, error: 'Task not found' });
      }
      const task = await boardService.moveTask(body);
      if (!task) {
        return reply.status(404).send({ success: false, error: 'Task not found' });
      }
      return reply.send({ success: true, data: task });
    } catch (error: unknown) {
      return reply.status(400).send({ success: false, error: getErrorMessage(error, 'Failed to move task') });
    }
  });

  // DELETE /api/tasks/:id
  fastify.delete('/api/tasks/:id', auth, async (request, reply) => {
    const { id } = request.params as { id: string };
    const workspaceId = await boardService.getWorkspaceIdForTask(id);
    if (!workspaceId || !(await workspaceService.isMember(request.user.userId, workspaceId))) {
      return reply.status(404).send({ success: false, error: 'Task not found' });
    }
    const deleted = await boardService.deleteTask(id);
    if (!deleted) {
      return reply.status(404).send({ success: false, error: 'Task not found' });
    }
    return reply.send({ success: true, message: 'Task deleted' });
  });
}
