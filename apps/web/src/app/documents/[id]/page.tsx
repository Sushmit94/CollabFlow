'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import type { Document } from '@collabflow/types';
import { WS_EVENTS } from '@collabflow/shared';
import { Shell } from '@/components/shell';
import { DocumentEditor } from '@/components/document-editor';
import { usePresence } from '@/hooks/use-presence';
import { api } from '@/lib/api';

const TYPING_IDLE_MS = 1500;

export default function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [document, setDocument] = useState<Document | null>(null);
  const [error, setError] = useState<string | null>(null);
  const user = { id: 'demo-user-1', name: 'Alex Morgan' };
  const { users, connected, send } = usePresence({ roomId: id, userId: user.id, name: user.name });
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      send({
        type: WS_EVENTS.TYPING_STOP,
        roomId: id,
        userId: user.id,
        payload: { name: user.name },
        timestamp: Date.now(),
      });
    }
  }, [id, send, user.id, user.name]);

  const handleTyping = useCallback(() => {
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      send({
        type: WS_EVENTS.TYPING_START,
        roomId: id,
        userId: user.id,
        payload: { name: user.name },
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
          userId: user.id,
          payload: { name: user.name },
          timestamp: Date.now(),
        });
      }
    }, TYPING_IDLE_MS);
  }, [id, send, user.id, user.name]);

  useEffect(() => {
    api.document(id).then(setDocument).catch((err) => setError(err instanceof Error ? err.message : 'Document not found'));
  }, [id]);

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
          currentUserId={user.id}
          onTyping={handleTyping}
          onSave={async (input) => {
            stopTyping();
            const updated = await api.updateDocument(id, input);
            setDocument(updated);
            send({ type: WS_EVENTS.DOC_UPDATE, roomId: id, userId: user.id, payload: updated, timestamp: Date.now() });
          }}
        />
      )}
    </Shell>
  );
}
