import { Prisma } from '@prisma/client';
import type {
  Board,
  Task,
  Column,
  TaskPriority,
  TaskStatus,
  CreateTaskInput,
  UpdateTaskInput,
  MoveTaskInput,
} from '@collabflow/types';
import { COLUMN_TITLES, TASK_STATUSES } from '@collabflow/shared';
import { prisma } from '../db.js';

type PrismaTask = Prisma.TaskGetPayload<object>;
type PrismaBoard = Prisma.BoardGetPayload<object> & { tasks: PrismaTask[] };

function toTask(task: PrismaTask): Task {
  return {
    id: task.id,
    title: task.title,
    description: task.description ?? undefined,
    status: task.status as TaskStatus,
    priority: task.priority as TaskPriority,
    assigneeId: task.assigneeId ?? undefined,
    boardId: task.boardId,
    order: task.order,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

function buildColumns(tasks: Task[]): Column[] {
  return TASK_STATUSES.map((status) => ({
    id: status,
    title: COLUMN_TITLES[status],
    tasks: tasks.filter((task) => task.status === status).sort((a, b) => a.order - b.order),
  }));
}

function toBoard(board: PrismaBoard): Board {
  return {
    id: board.id,
    name: board.name,
    workspaceId: board.workspaceId,
    columns: buildColumns(board.tasks.map(toTask)),
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
  };
}

function isNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

export const boardService = {
  async getAll(workspaceId: string): Promise<Board[]> {
    const boards = await prisma.board.findMany({
      where: { workspaceId },
      include: { tasks: true },
      orderBy: { createdAt: 'asc' },
    });
    return boards.map(toBoard);
  },

  async getById(id: string): Promise<Board | null> {
    const board = await prisma.board.findUnique({
      where: { id },
      include: { tasks: true },
    });
    return board ? toBoard(board) : null;
  },

  async getWorkspaceIdForBoard(boardId: string): Promise<string | null> {
    const board = await prisma.board.findUnique({
      where: { id: boardId },
      select: { workspaceId: true },
    });
    return board?.workspaceId ?? null;
  },

  async getWorkspaceIdForTask(taskId: string): Promise<string | null> {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { board: { select: { workspaceId: true } } },
    });
    return task?.board.workspaceId ?? null;
  },

  async createTask(input: CreateTaskInput): Promise<Task> {
    const task = await prisma.$transaction(async (tx) => {
      const aggregate = await tx.task.aggregate({
        where: { boardId: input.boardId, status: input.status },
        _max: { order: true },
      });
      const order = (aggregate._max.order ?? -1) + 1;

      return tx.task.create({
        data: {
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          boardId: input.boardId,
          assigneeId: input.assigneeId,
          order,
        },
      });
    });

    return toTask(task);
  },

  async updateTask(id: string, input: UpdateTaskInput): Promise<Task | null> {
    try {
      const task = await prisma.task.update({
        where: { id },
        data: {
          ...(input.title !== undefined && { title: input.title }),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.status !== undefined && { status: input.status }),
          ...(input.priority !== undefined && { priority: input.priority }),
          ...(input.order !== undefined && { order: input.order }),
          ...(input.assigneeId !== undefined && { assigneeId: input.assigneeId }),
        },
      });
      return toTask(task);
    } catch (error: unknown) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async moveTask(input: MoveTaskInput): Promise<Task | null> {
    return prisma.$transaction(async (tx) => {
      const task = await tx.task.findUnique({ where: { id: input.taskId } });
      if (!task) return null;

      const statuses = task.status === input.newStatus ? [task.status] : [task.status, input.newStatus];
      const siblings = await tx.task.findMany({
        where: {
          boardId: task.boardId,
          status: { in: statuses },
          id: { not: task.id },
        },
        orderBy: { order: 'asc' },
      });

      // Close the gap left in the source column.
      if (task.status !== input.newStatus) {
        const oldColumn = siblings.filter((sibling) => sibling.status === task.status);
        for (let i = 0; i < oldColumn.length; i++) {
          const sibling = oldColumn[i];
          if (sibling.order !== i) {
            await tx.task.update({ where: { id: sibling.id }, data: { order: i } });
          }
        }
      }

      // Insert the moved task at the requested position and reindex the target column.
      const newColumn = siblings
        .filter((sibling) => sibling.status === input.newStatus)
        .map((sibling) => sibling.id);
      const insertAt = Math.min(input.newOrder, newColumn.length);
      newColumn.splice(insertAt, 0, task.id);

      let moved: PrismaTask | null = null;
      for (let i = 0; i < newColumn.length; i++) {
        const id = newColumn[i];
        if (id === task.id) {
          moved = await tx.task.update({
            where: { id },
            data: { status: input.newStatus, order: i },
          });
        } else {
          await tx.task.update({ where: { id }, data: { order: i } });
        }
      }

      return moved;
    }).then((task) => (task ? toTask(task) : null));
  },

  async deleteTask(id: string): Promise<boolean> {
    const result = await prisma.task.deleteMany({ where: { id } });
    return result.count > 0;
  },
};
