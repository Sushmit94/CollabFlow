import { Prisma } from '@prisma/client';
import type { Document, CreateDocumentInput, UpdateDocumentInput } from '@collabflow/types';
import { prisma } from '../db.js';

type PrismaDocument = Prisma.DocumentGetPayload<object>;

function toDocument(doc: PrismaDocument): Document {
  return {
    id: doc.id,
    title: doc.title,
    content: doc.content,
    workspaceId: doc.workspaceId,
    createdBy: doc.createdBy,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function isNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

export const documentService = {
  async getAll(workspaceId: string): Promise<Document[]> {
    const documents = await prisma.document.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
    });
    return documents.map(toDocument);
  },

  async getById(id: string): Promise<Document | null> {
    const doc = await prisma.document.findUnique({ where: { id } });
    return doc ? toDocument(doc) : null;
  },

  async getWorkspaceId(id: string): Promise<string | null> {
    const doc = await prisma.document.findUnique({
      where: { id },
      select: { workspaceId: true },
    });
    return doc?.workspaceId ?? null;
  },

  async create(input: CreateDocumentInput, userId: string): Promise<Document> {
    const doc = await prisma.document.create({
      data: {
        title: input.title,
        content: '',
        workspaceId: input.workspaceId,
        createdBy: userId,
      },
    });
    return toDocument(doc);
  },

  async update(id: string, input: UpdateDocumentInput): Promise<Document | null> {
    try {
      const doc = await prisma.document.update({
        where: { id },
        data: {
          ...(input.title !== undefined && { title: input.title }),
          ...(input.content !== undefined && { content: input.content }),
        },
      });
      return toDocument(doc);
    } catch (error: unknown) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async delete(id: string): Promise<boolean> {
    const result = await prisma.document.deleteMany({ where: { id } });
    return result.count > 0;
  },
};
