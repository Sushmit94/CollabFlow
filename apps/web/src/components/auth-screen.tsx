'use client';

import Link from 'next/link';
import { ArrowRight, LogIn, UserPlus, Workflow } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useWorkspaceStore } from '@/stores/workspace-store';

type AuthMode = 'login' | 'register';

export function AuthScreen({ onSuccess }: { onSuccess?: () => void }) {
  const { login, register, error: storeError } = useWorkspaceStore();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const displayError = error ?? storeError;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const signInDemo = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await login('alex@collabflow.dev', 'password123');
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="panel auth-card">
        <div className="auth-header">
          <Link href="/" className="brand" style={{ color: 'var(--ink)' }}>
            <span className="brand-mark" style={{ background: '#20343b', color: '#fffdfa' }}>
              <Workflow size={18} />
            </span>
            <span>CollabFlow</span>
          </Link>
          <span className="pill">JWT Auth</span>
        </div>

        <h1 className="auth-title">
          {mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}
        </h1>
        <p className="subtle" style={{ margin: '6px 0 18px' }}>
          {mode === 'login'
            ? 'Access your documents, Kanban boards, and live rooms.'
            : 'We will provision a personal workspace and Sprint Board for you.'}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            <LogIn size={15} />
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            <UserPlus size={15} />
            Create account
          </button>
        </div>

        {displayError && (
          <div className="auth-error" role="alert">
            {displayError}
          </div>
        )}

        <form className="form-row" onSubmit={submit} style={{ gap: 12 }}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>Full name</span>
              <input
                className="input"
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Alex Morgan"
                autoComplete="name"
              />
            </label>
          )}

          <label className="auth-field">
            <span>Email</span>
            <input
              className="input"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="alex@collabflow.dev"
              autoComplete="email"
            />
          </label>

          <label className="auth-field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 6 characters"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          <button className="primary-button auth-submit" type="submit" disabled={submitting}>
            <span>{submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="auth-divider">
          <span>or</span>
        </div>

        <button
          type="button"
          className="secondary-button auth-submit"
          onClick={signInDemo}
          disabled={submitting}
        >
          Use demo account (alex@collabflow.dev)
        </button>
      </div>
    </div>
  );
}
