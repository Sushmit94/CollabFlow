import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import type { User } from '@collabflow/types';
import { generateShortId, slugify } from '@collabflow/utils';
import { prisma } from '../db.js';

type PrismaUser = Prisma.UserGetPayload<object>;

function toPublicUser(user: PrismaUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? undefined,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export const authService = {
  async register(name: string, email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new Error('Email already registered');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const workspaceSlug = `${slugify(name) || 'workspace'}-${generateShortId(6)}`;

    try {
      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { name, email: normalizedEmail, passwordHash },
        });

        const workspace = await tx.workspace.create({
          data: {
            name: `${name}'s Workspace`,
            slug: workspaceSlug,
            ownerId: created.id,
          },
        });

        await tx.workspaceMember.create({
          data: { workspaceId: workspace.id, userId: created.id, role: 'owner' },
        });

        await tx.board.create({
          data: { name: 'Sprint Board', workspaceId: workspace.id },
        });

        return created;
      });

      return toPublicUser(user);
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        throw new Error('Email already registered');
      }
      throw error;
    }
  },

  async login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new Error('Invalid credentials');
    }

    return toPublicUser(user);
  },

  async getUserById(id: string): Promise<User | null> {
    const user = await prisma.user.findUnique({ where: { id } });
    return user ? toPublicUser(user) : null;
  },
};
