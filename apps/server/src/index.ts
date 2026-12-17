import './env.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { config } from './config.js';
import { prisma } from './db.js';
import { authRoutes } from './routes/auth.js';
import { boardRoutes } from './routes/boards.js';
import { documentRoutes } from './routes/documents.js';
import { workspaceRoutes } from './routes/workspaces.js';
import { handleWebSocket } from './websocket/handler.js';

const app = Fastify({
  logger: {
    level: config.isDev ? 'info' : 'warn',
  },
});

await app.register(cors, {
  origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((origin) => origin.trim()),
  credentials: true,
});

await app.register(jwt, {
  secret: config.jwtSecret,
  sign: { expiresIn: config.jwtExpiresIn },
});

app.decorate('authenticate', async (request, reply) => {
  try {
    await request.jwtVerify();
  } catch {
    await reply.status(401).send({ success: false, error: 'Unauthorized' });
  }
});

await app.register(websocket);
await app.register(authRoutes);
await app.register(workspaceRoutes);
await app.register(boardRoutes);
await app.register(documentRoutes);

app.get('/health', async () => ({
  status: 'ok',
  service: 'collabflow-server',
  timestamp: new Date().toISOString(),
}));

app.get(
  '/ws',
  {
    websocket: true,
    preValidation: async (request, reply) => {
      const authHeader = request.headers.authorization;
      const headerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
      const token = (request.query as { token?: string }).token || headerToken;
      if (!token) {
        return reply.status(401).send({ success: false, error: 'Unauthorized' });
      }
      try {
        request.user = app.jwt.verify(token) as { userId: string; email: string; name: string };
      } catch {
        return reply.status(401).send({ success: false, error: 'Invalid or expired token' });
      }
    },
  },
  (socket, request) => {
    handleWebSocket(socket, { userId: request.user.userId, name: request.user.name });
  }
);

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await prisma.$disconnect().catch(() => undefined);
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
  await app.listen({ port: config.port, host: config.host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
