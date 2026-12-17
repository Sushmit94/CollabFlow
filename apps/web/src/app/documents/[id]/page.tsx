'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import type { Document } from '@collabflow/types';
import { WS_EVENTS } from '@collabflow/shared';
import { AuthGate } from '@/components/auth-gate';
import { DocumentEditor } from '@/components/document-editor';
import { Shell } from '@/components/shell';
import { usePresence } from '@/hooks/use-presence';
import { ApiError, api } from '@/lib/api';
import { useWorkspaceStore } from '@/stores/workspace-store';

const TYPING_IDLE_MS = 1500;

export default function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  return (
    <AuthGate>
      <DocumentRoom id={id} />
    </AuthGate>
  );
}

function DocumentRoom({ id }: { id: string }) {
  const auth = useWorkspaceStore((state) => state.auth);
  const logout = useWorkspaceStore((state) => state.logout);
  const userId = auth?.user.id ?? '';
  const userName = auth?.user.name ?? '';
  const token = auth?.token ?? null;

  const [document, setDocument] = useState<Document | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { users, connected, send } = usePresence({
    roomId: id,
    userId,
    name: userName,
    token,
  });
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current && userId) {
      isTypingRef.current = false;
      send({
        type: WS_EVENTS.TYPING_STOP,
        roomId: id,
        userId,
        payload: { name: userName },
        timestamp: Date.now(),
      });
    }
  }, [id, send, userId, userName]);

  const handleTyping = useCallback(() => {
    if (!userId) return;
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      send({
        type: WS_EVENTS.TYPING_START,
        roomId: id,
        userId,
        payload: { name: userName },
        timestamp: Date.now(),
      });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      typingTimeoutRef.current = null;
      if (isTypingRef.current) {
        isTypingRef.current = false;
        send({
          type: WS_EVENTS.TYPING_STOP,
          roomId: id,
          userId,
          payload: { name: userName },
          timestamp: Date.now(),
        });
      }
    }, TYPING_IDLE_MS);
  }, [id, send, userId, userName]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setError(null);
    api
      .document(id)
      .then((doc) => {
        if (active) setDocument(doc);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          logout();
          return;
        }
        setError(err instanceof Error ? err.message : 'Document not found');
      });
    return () => {
      active = false;
    };
  }, [id, logout, token]);

  useEffect(() => {
    return () => stopTyping();
  }, [stopTyping]);

  return (
    <Shell active="documents">
      <div className="topbar">
        <Link href="/app" className="secondary-button"><ArrowLeft size={17} />Workspace</Link>
      </div>
      {error && <div className="panel" style={{ padding: 18, color: 'var(--red)' }}>{error}</div>}
      {!document && !error && <div className="panel" style={{ padding: 18 }}>Loading document...</div>}
      {document && (
        <DocumentEditor
          document={document}
          presence={users}
          connected={connected}
          currentUserId={userId}
          onTyping={handleTyping}
          onSave={async (input) => {
            stopTyping();
            setError(null);
            try {
              const updated = await api.updateDocument(id, input);
              setDocument(updated);
              send({
                type: WS_EVENTS.DOC_UPDATE,
                roomId: id,
                userId,
                payload: updated,
                timestamp: Date.now(),
              });
            } catch (err) {
              if (err instanceof ApiError && err.status === 401) {
                logout();
                return;
              }
              setError(err instanceof Error ? err.message : 'Failed to save document');
            }
          }}
        />
      )}
    </Shell>
  );
}
