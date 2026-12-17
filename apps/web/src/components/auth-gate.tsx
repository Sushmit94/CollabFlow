'use client';

import { useEffect } from 'react';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { AuthScreen } from './auth-screen';

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { auth, ready, initialize } = useWorkspaceStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (!ready) {
    return (
      <div className="auth-page">
        <div className="panel" style={{ padding: 20 }}>Restoring session...</div>
      </div>
    );
  }

  if (!auth) {
    return <AuthScreen />;
  }

  return <>{children}</>;
}
