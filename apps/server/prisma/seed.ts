import '../src/env.js';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEMO_USER_ID = 'demo-user-1';
const DEMO_WORKSPACE_ID = 'workspace-1';
const DEMO_BOARD_ID = 'board-1';

const welcomeDocContent = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Welcome to CollabFlow 👋' }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'This is a real-time collaborative document editor. Start typing to see changes sync across all connected clients instantly.',
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Features' }],
    },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Real-time collaboration with Yjs CRDTs' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Conflict-free document merging' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Live cursor and presence tracking' }] }] },
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Optimistic UI with rollback' }] }] },
      ],
    },
  ],
});

const roadmapDocContent = JSON.stringify({
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Q3 2026 Roadmap' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Our key objectives for the quarter.' }] },
  ],
});

const apiNotesDocContent = JSON.stringify({
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'API Design Notes' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'REST endpoints and WebSocket protocol design decisions.' }] },
  ],
});

const documents = [
  { id: 'doc-1', title: 'Welcome to CollabFlow', content: welcomeDocContent },
  { id: 'doc-2', title: 'Project Roadmap Q3 2026', content: roadmapDocContent },
  { id: 'doc-3', title: 'API Design Notes', content: apiNotesDocContent },
];

const tasks = [
  { id: 't-1', title: 'Set up CI/CD pipeline', description: 'Configure GitHub Actions for automated testing and deployment', status: 'done', priority: 'high', order: 0, assigneeId: DEMO_USER_ID },
  { id: 't-2', title: 'Implement WebSocket authentication', description: 'Add JWT token verification to WebSocket handshake', status: 'done', priority: 'high', order: 1, assigneeId: null },
  { id: 't-3', title: 'Build Kanban board UI', description: 'Create drag-and-drop Kanban board with column management', status: 'review', priority: 'medium', order: 0, assigneeId: DEMO_USER_ID },
  { id: 't-4', title: 'Add presence cursors', description: 'Show live cursor positions for all connected users', status: 'in_progress', priority: 'high', order: 0, assigneeId: DEMO_USER_ID },
  { id: 't-5', title: 'Implement Yjs CRDT sync', description: 'Integrate Yjs for conflict-free real-time document editing', status: 'in_progress', priority: 'urgent', order: 1, assigneeId: null },
  { id: 't-6', title: 'Design landing page', description: 'Create a stunning landing page with hero section and feature showcase', status: 'todo', priority: 'medium', order: 0, assigneeId: null },
  { id: 't-7', title: 'Redis Pub/Sub integration', description: 'Set up Redis for cross-instance message broadcasting', status: 'todo', priority: 'high', order: 1, assigneeId: null },
  { id: 't-8', title: 'Offline sync support', description: 'Handle offline edits and reconcile when connection restored', status: 'backlog', priority: 'low', order: 0, assigneeId: null },
  { id: 't-9', title: 'E2E encryption', description: 'Encrypt document content end-to-end', status: 'backlog', priority: 'low', order: 1, assigneeId: null },
  { id: 't-10', title: 'Mobile responsive layout', description: 'Ensure all views work on mobile and tablet', status: 'backlog', priority: 'medium', order: 2, assigneeId: null },
];

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);

  await prisma.user.upsert({
    where: { id: DEMO_USER_ID },
    update: { name: 'Alex Morgan', email: 'alex@collabflow.dev', passwordHash },
    create: {
      id: DEMO_USER_ID,
      name: 'Alex Morgan',
      email: 'alex@collabflow.dev',
      passwordHash,
    },
  });

  await prisma.workspace.upsert({
    where: { id: DEMO_WORKSPACE_ID },
    update: { name: 'CollabFlow Demo', ownerId: DEMO_USER_ID },
    create: {
      id: DEMO_WORKSPACE_ID,
      name: 'CollabFlow Demo',
      slug: 'demo',
      ownerId: DEMO_USER_ID,
    },
  });

  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId: DEMO_WORKSPACE_ID, userId: DEMO_USER_ID } },
    update: { role: 'owner' },
    create: {
      workspaceId: DEMO_WORKSPACE_ID,
      userId: DEMO_USER_ID,
      role: 'owner',
    },
  });

  for (const doc of documents) {
    await prisma.document.upsert({
      where: { id: doc.id },
      update: { title: doc.title, content: doc.content, workspaceId: DEMO_WORKSPACE_ID, createdBy: DEMO_USER_ID },
      create: {
        id: doc.id,
        title: doc.title,
        content: doc.content,
        workspaceId: DEMO_WORKSPACE_ID,
        createdBy: DEMO_USER_ID,
      },
    });
  }

  await prisma.board.upsert({
    where: { id: DEMO_BOARD_ID },
    update: { name: 'Sprint Board', workspaceId: DEMO_WORKSPACE_ID },
    create: {
      id: DEMO_BOARD_ID,
      name: 'Sprint Board',
      workspaceId: DEMO_WORKSPACE_ID,
    },
  });

  for (const task of tasks) {
    await prisma.task.upsert({
      where: { id: task.id },
      update: { ...task, boardId: DEMO_BOARD_ID },
      create: { ...task, boardId: DEMO_BOARD_ID },
    });
  }

  console.log('Seed complete: demo user alex@collabflow.dev / password123');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
