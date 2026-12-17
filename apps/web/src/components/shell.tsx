'use client';

import Link from 'next/link';
import { FileText, KanbanSquare, LayoutDashboard, LogOut, Workflow } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function Shell({
  children,
  active = 'dashboard',
}: {
  children: React.ReactNode;
  active?: 'dashboard' | 'documents' | 'board';
}) {
  const { auth, workspaces, workspaceId, selectWorkspace, logout } = useWorkspaceStore();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/app" className="brand">
          <span className="brand-mark"><Workflow size={18} /></span>
          <span>CollabFlow</span>
        </Link>

        {workspaces.length > 1 && (
          <select
            className="sidebar-select"
            aria-label="Active workspace"
            value={workspaceId || ''}
            onChange={(event) => selectWorkspace(event.target.value)}
          >
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        )}

        <nav className="nav-stack" aria-label="Workspace">
          <Link className={`nav-item ${active === 'dashboard' ? 'active' : ''}`} href="/app">
            <LayoutDashboard size={18} /><span>Dashboard</span>
          </Link>
          <Link className={`nav-item ${active === 'documents' ? 'active' : ''}`} href="/app#documents">
            <FileText size={18} /><span>Documents</span>
          </Link>
          <Link className={`nav-item ${active === 'board' ? 'active' : ''}`} href="/app#board">
            <KanbanSquare size={18} /><span>Board</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          {auth ? (
            <div className="sidebar-user">
              <div className="sidebar-user-name">{auth.user.name}</div>
              <div className="sidebar-user-email">{auth.user.email}</div>
              <button type="button" className="logout-button" onClick={logout}>
                <LogOut size={15} />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <Link href="/login" className="nav-item">
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
