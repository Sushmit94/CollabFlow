'use client';

import { initials } from '@/lib/format';
import type { PresenceUser } from '@collabflow/types';

const MAX_VISIBLE_AVATARS = 6;

function formatTypingLabel(typingUsers: PresenceUser[]): string | null {
  if (typingUsers.length === 0) return null;
  if (typingUsers.length === 1) return `${typingUsers[0].name} is typing…`;
  if (typingUsers.length === 2) return `${typingUsers[0].name} and ${typingUsers[1].name} are typing…`;
  return `${typingUsers[0].name} and ${typingUsers.length - 1} others are typing…`;
}

export function PresenceStrip({
  users,
  connected,
  currentUserId,
}: {
  users: PresenceUser[];
  connected: boolean;
  currentUserId?: string;
}) {
  const visibleUsers = users.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = users.length - visibleUsers.length;
  const typingUsers = users.filter((user) => user.isTyping && user.userId !== currentUserId);
  const typingLabel = formatTypingLabel(typingUsers);

  return (
    <div className="presence" title={connected ? 'WebSocket connected' : 'WebSocket disconnected'}>
      <span className={`status-dot ${connected ? 'live' : ''}`} />
      {visibleUsers.map((user) => (
        <span
          className={`avatar ${user.isTyping ? 'is-typing' : ''}`}
          key={user.userId}
          style={{ backgroundColor: user.color }}
          title={user.isTyping ? `${user.name} (typing…)` : user.name}
        >
          {initials(user.name)}
        </span>
      ))}
      {overflowCount > 0 && (
        <span className="avatar" style={{ backgroundColor: 'var(--muted)' }} title={`${overflowCount} more online`}>
          +{overflowCount}
        </span>
      )}
      <span className="subtle">{users.length} online</span>
      {typingLabel && (
        <span className="typing-indicator" aria-live="polite">
          {typingLabel}
        </span>
      )}
    </div>
  );
}
