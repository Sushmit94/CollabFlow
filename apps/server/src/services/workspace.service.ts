import { Prisma } from '@prisma/client';
import type { Workspace } from '@collabflow/types';
import { prisma } from '../db.js';

type PrismaWorkspace = Prisma.WorkspaceGetPayload<object>;

function toWorkspace(workspace: PrismaWorkspace): Workspace {
  return {
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    ownerId: workspace.ownerId,
    createdAt: workspace.createdAt.toISOString(),
    updatedAt: workspace.updatedAt.toISOString(),
  };
}

// A user can access a workspace if they own it or were added as a member.
function accessFilter(userId: string, workspaceId?: string) {
  return {
    ...(workspaceId ? { id: workspaceId } : {}),
    OR: [{ ownerId: userId }, { members: { some: { userId } } }],
  };
}

export const workspaceService = {
  async listForUser(userId: string): Promise<Workspace[]> {
    const workspaces = await prisma.workspace.findMany({
      where: accessFilter(userId),
      orderBy: { createdAt: 'asc' },
    });
    return workspaces.map(toWorkspace);
  },

  async isMember(userId: string, workspaceId: string): Promise<boolean> {
    const count = await prisma.workspace.count({
      where: accessFilter(userId, workspaceId),
    });
    return count > 0;
  },

  async getDefaultForUser(userId: string): Promise<Workspace | null> {
    const workspace = await prisma.workspace.findFirst({
      where: accessFilter(userId),
      orderBy: { createdAt: 'asc' },
    });
    return workspace ? toWorkspace(workspace) : null;
  },
};
