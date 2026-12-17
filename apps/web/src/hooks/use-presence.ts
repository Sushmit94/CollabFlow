'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PresenceUser, WSMessage } from '@collabflow/types';
import { WS_EVENTS } from '@collabflow/shared';

// Local dev points at the Fastify server directly. In production this stays
// empty and the socket connects to the current origin, which the public /ws
// rewrite routes to the server service.
const CONFIGURED_WS_URL = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '');

function resolveWsUrl(): string {
  if (CONFIGURED_WS_URL) return CONFIGURED_WS_URL;
  if (process.env.NODE_ENV === 'development') return 'ws://localhost:4000';
  if (typeof window === 'undefined') return '';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

type UsePresenceOptions = {
  roomId?: string | null;
  userId?: string | null;
  name?: string | null;
  token?: string | null;
};

export function usePresence({ roomId, userId, name, token }: UsePresenceOptions) {
  const socketRef = useRef<WebSocket | null>(null);
  const [users, setUsers] = useState<PresenceUser[]>([]);
  const [connected, setConnected] = useState(false);

  const send = useCallback((message: WSMessage) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    }
  }, []);

  useEffect(() => {
    if (!roomId || !userId || !token) {
      setUsers([]);
      setConnected(false);
      return;
    }

    const wsUrl = resolveWsUrl();
    if (!wsUrl) return;

    const socket = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(token)}`);
    socketRef.current = socket;

    socket.onopen = () => {
      setConnected(true);
      send({
        type: WS_EVENTS.JOIN_ROOM,
        roomId,
        userId,
        payload: { name: name || 'Member' },
        timestamp: Date.now(),
      });
    };

    socket.onmessage = (event) => {
      let message: WSMessage;
      try {
        message = JSON.parse(event.data) as WSMessage;
      } catch {
        return;
      }
      if (message.type === WS_EVENTS.PRESENCE_SYNC) {
        setUsers(message.payload as PresenceUser[]);
      }
      if (message.type === WS_EVENTS.PRESENCE_UPDATE) {
        const nextUser = message.payload as PresenceUser;
        setUsers((current) => [...current.filter((user) => user.userId !== nextUser.userId), nextUser]);
      }
      if (message.type === WS_EVENTS.TYPING_START || message.type === WS_EVENTS.TYPING_STOP) {
        const isTyping = message.type === WS_EVENTS.TYPING_START;
        setUsers((current) =>
          current.map((user) =>
            user.userId === message.userId ? { ...user, isTyping } : user
          )
        );
      }
      if (message.type === WS_EVENTS.LEAVE_ROOM) {
        setUsers((current) => current.filter((user) => user.userId !== message.userId));
      }
    };

    socket.onclose = () => setConnected(false);
    socket.onerror = () => setConnected(false);

    return () => {
      socket.close();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setConnected(false);
      setUsers([]);
    };
  }, [name, roomId, send, token, userId]);

  return useMemo(() => ({ users, connected, send }), [users, connected, send]);
}
