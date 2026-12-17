import type { WebSocket } from 'ws';
import { WS_EVENTS } from '@collabflow/shared';
import type { WSMessage, PresenceUser } from '@collabflow/types';
import { getPresenceColor } from '@collabflow/utils';
import { workspaceService } from '../services/workspace.service.js';
import { documentService } from '../services/document.service.js';

// ─── Room Management ────────────────────────────────────
interface ConnectedClient {
  ws: WebSocket;
  userId: string;
  name: string;
  roomId: string;
  presence: PresenceUser;
}

export interface WsUser {
  userId: string;
  name: string;
}

const rooms = new Map<string, Map<string, ConnectedClient>>();

function broadcastToRoom(roomId: string, message: WSMessage, excludeUserId?: string) {
  const room = rooms.get(roomId);
  if (!room) return;

  const payload = JSON.stringify(message);
  for (const [userId, client] of room) {
    if (userId !== excludeUserId && client.ws.readyState === 1) {
      client.ws.send(payload);
    }
  }
}

function getPresenceList(roomId: string): PresenceUser[] {
  const room = rooms.get(roomId);
  if (!room) return [];
  return Array.from(room.values()).map((c) => c.presence);
}

async function canAccessRoom(userId: string, roomId: string): Promise<boolean> {
  if (await workspaceService.isMember(userId, roomId)) return true;
  const workspaceId = await documentService.getWorkspaceId(roomId);
  if (!workspaceId) return false;
  return workspaceService.isMember(userId, workspaceId);
}

function removeClient(client: ConnectedClient) {
  const room = rooms.get(client.roomId);
  if (!room) return;
  // Another connection from the same user may have replaced this entry.
  if (room.get(client.userId) !== client) return;

  room.delete(client.userId);
  broadcastToRoom(client.roomId, {
    type: 'leave_room',
    roomId: client.roomId,
    userId: client.userId,
    payload: { name: client.name },
    timestamp: Date.now(),
  });

  if (room.size === 0) {
    rooms.delete(client.roomId);
  }
}

function sendError(ws: WebSocket, roomId: string, message: string) {
  ws.send(
    JSON.stringify({
      type: 'error',
      roomId,
      userId: 'server',
      payload: { message },
      timestamp: Date.now(),
    } satisfies WSMessage)
  );
}

export function handleWebSocket(ws: WebSocket, user: WsUser) {
  let currentClient: ConnectedClient | null = null;

  async function processMessage(rawData: { toString(): string }) {
    const message: WSMessage = JSON.parse(rawData.toString());

    switch (message.type) {
      case WS_EVENTS.JOIN_ROOM: {
        const { roomId } = message;
        if (!roomId) return;

        const allowed = await canAccessRoom(user.userId, roomId);
        if (ws.readyState !== 1) return;

        if (!allowed) {
          sendError(ws, roomId, 'Forbidden');
          return;
        }

        if (currentClient && currentClient.roomId !== roomId) {
          removeClient(currentClient);
          currentClient = null;
        }

        // Create room if it doesn't exist
        if (!rooms.has(roomId)) {
          rooms.set(roomId, new Map());
        }

        const presence: PresenceUser = {
          userId: user.userId,
          name: user.name,
          color: getPresenceColor(user.userId),
          isTyping: false,
          lastSeen: Date.now(),
          page: roomId,
        };

        currentClient = { ws, userId: user.userId, name: user.name, roomId, presence };
        rooms.get(roomId)!.set(user.userId, currentClient);

        // Send current presence state to the new user
        const syncMessage: WSMessage<PresenceUser[]> = {
          type: 'presence_sync',
          roomId,
          userId: 'server',
          payload: getPresenceList(roomId),
          timestamp: Date.now(),
        };
        ws.send(JSON.stringify(syncMessage));

        // Broadcast join to others
        broadcastToRoom(roomId, {
          type: 'presence_update',
          roomId,
          userId: user.userId,
          payload: presence,
          timestamp: Date.now(),
        }, user.userId);

        console.log(`[WS] ${user.name} joined room ${roomId} (${rooms.get(roomId)!.size} users)`);
        break;
      }

      case WS_EVENTS.LEAVE_ROOM: {
        if (!currentClient) return;
        removeClient(currentClient);
        currentClient = null;
        break;
      }

      case WS_EVENTS.CURSOR_MOVE: {
        if (!currentClient) return;
        currentClient.presence.cursor = message.payload as PresenceUser['cursor'];
        currentClient.presence.lastSeen = Date.now();

        broadcastToRoom(currentClient.roomId, {
          type: 'cursor_move',
          roomId: currentClient.roomId,
          userId: currentClient.userId,
          payload: message.payload,
          timestamp: Date.now(),
        }, currentClient.userId);
        break;
      }

      case WS_EVENTS.TYPING_START: {
        if (!currentClient) return;
        currentClient.presence.isTyping = true;
        broadcastToRoom(currentClient.roomId, {
          type: 'typing_start',
          roomId: currentClient.roomId,
          userId: currentClient.userId,
          payload: { name: currentClient.name },
          timestamp: Date.now(),
        }, currentClient.userId);
        break;
      }

      case WS_EVENTS.TYPING_STOP: {
        if (!currentClient) return;
        currentClient.presence.isTyping = false;
        broadcastToRoom(currentClient.roomId, {
          type: 'typing_stop',
          roomId: currentClient.roomId,
          userId: currentClient.userId,
          payload: { name: currentClient.name },
          timestamp: Date.now(),
        }, currentClient.userId);
        break;
      }

      case WS_EVENTS.DOC_UPDATE:
      case WS_EVENTS.TASK_MOVE:
      case WS_EVENTS.TASK_CREATE:
      case WS_EVENTS.TASK_UPDATE:
      case WS_EVENTS.TASK_DELETE: {
        if (!currentClient) return;
        // Relay with server-side identity so clients cannot spoof other users.
        broadcastToRoom(currentClient.roomId, {
          type: message.type,
          roomId: currentClient.roomId,
          userId: currentClient.userId,
          payload: message.payload,
          timestamp: Date.now(),
        }, currentClient.userId);
        break;
      }

      default:
        console.log(`[WS] Unknown message type: ${message.type}`);
    }
  }

  ws.on('message', (rawData) => {
    processMessage(rawData).catch((error) => {
      console.error('[WS] Error processing message:', error);
      if (ws.readyState === 1) {
        sendError(ws, '', 'Invalid message');
      }
    });
  });

  ws.on('close', () => {
    if (currentClient) {
      const { roomId, name } = currentClient;
      removeClient(currentClient);
      currentClient = null;
      console.log(`[WS] ${name} left room ${roomId} (${rooms.get(roomId)?.size ?? 0} users remaining)`);
    }
  });

  ws.on('error', (error) => {
    console.error('[WS] Connection error:', error);
  });
}
