'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AuthScreen } from '@/components/auth-screen';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function LoginPage() {
  const router = useRouter();
  const { auth, ready, initialize } = useWorkspaceStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (ready && auth) {
      router.replace('/app');
    }
  }, [auth, ready, router]);

  if (!ready) {
    return (
      <div className="auth-page">
        <div className="panel" style={{ padding: 20 }}>Checking session...</div>
      </div>
    );
  }

  if (auth) {
    return null;
  }

  return <AuthScreen onSuccess={() => router.replace('/app')} />;
}
