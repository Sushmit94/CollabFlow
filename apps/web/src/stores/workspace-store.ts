'use client';

import { create } from 'zustand';
import type { AuthPayload, Board, Document, Task, TaskStatus, Workspace } from '@collabflow/types';
import { ApiError, api, clearToken, getToken, setToken } from '@/lib/api';

type WorkspaceState = {
  auth: AuthPayload | null;
  workspaces: Workspace[];
  workspaceId: string | null;
  documents: Document[];
  boards: Board[];
  ready: boolean;
  loading: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  loadWorkspace: () => Promise<void>;
  createDocument: (title: string) => Promise<Document>;
  updateDocument: (id: string, input: Partial<Pick<Document, 'title' | 'content'>>) => Promise<Document>;
  createTask: (title: string, description: string, status: TaskStatus, priority: Task['priority']) => Promise<void>;
  moveTask: (taskId: string, status: TaskStatus, order: number) => Promise<void>;
};

let initPromise: Promise<void> | null = null;

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  const resetSession = (error: string | null = null) => {
    clearToken();
    set({
      auth: null,
      workspaces: [],
      workspaceId: null,
      documents: [],
      boards: [],
      loading: false,
      error,
      ready: true,
    });
  };

  const handleAuthError = (error: unknown): boolean => {
    if (error instanceof ApiError && error.status === 401) {
      resetSession('Your session expired. Please sign in again.');
      return true;
    }
    return false;
  };

  const loadAccount = async () => {
    const workspaces = await api.workspaces();
    const previous = get().workspaceId;
    const workspaceId =
      previous && workspaces.some((workspace) => workspace.id === previous)
        ? previous
        : workspaces[0]?.id ?? null;

    set({ workspaces, workspaceId });
    if (workspaceId) {
      await get().loadWorkspace();
    } else {
      set({ documents: [], boards: [] });
    }
  };

  const hydrateSession = async () => {
    const token = getToken();
    if (!token) {
      set({ auth: null, workspaces: [], workspaceId: null, documents: [], boards: [] });
      return;
    }
    try {
      const user = await api.me();
      set({ auth: { token, user } });
      await loadAccount();
    } catch {
      clearToken();
      set({ auth: null, workspaces: [], workspaceId: null, documents: [], boards: [] });
    }
  };

  const acceptAuth = async (auth: AuthPayload) => {
    setToken(auth.token);
    set({ auth, workspaces: [], workspaceId: null, documents: [], boards: [], ready: true, error: null });
    try {
      await loadAccount();
    } catch (err) {
      if (!handleAuthError(err)) {
        set({ error: err instanceof Error ? err.message : 'Failed to load workspaces' });
      }
    }
  };

  return {
    auth: null,
    workspaces: [],
    workspaceId: null,
    documents: [],
    boards: [],
    ready: false,
    loading: false,
    error: null,
    async initialize() {
      if (get().ready) return;
      if (initPromise) return initPromise;
      initPromise = (async () => {
        set({ loading: true, error: null });
        try {
          await hydrateSession();
        } finally {
          set({ ready: true, loading: false });
          initPromise = null;
        }
      })();
      return initPromise;
    },
    async login(email, password) {
      const auth = await api.login(email, password);
      await acceptAuth(auth);
    },
    async register(name, email, password) {
      const auth = await api.register(name, email, password);
      await acceptAuth(auth);
    },
    logout() {
      resetSession();
    },
    async selectWorkspace(workspaceId) {
      set({ workspaceId });
      await get().loadWorkspace();
    },
    async loadWorkspace() {
      const workspaceId = get().workspaceId;
      if (!workspaceId) {
        set({ documents: [], boards: [], loading: false });
        return;
      }
      set({ loading: true, error: null });
      try {
        const [documents, boards] = await Promise.all([
          api.documents(workspaceId),
          api.boards(workspaceId),
        ]);
        set({ documents, boards, loading: false });
      } catch (error) {
        if (!handleAuthError(error)) {
          set({ error: error instanceof Error ? error.message : 'Failed to load workspace', loading: false });
        }
      }
    },
    async createDocument(title) {
      const workspaceId = get().workspaceId;
      if (!workspaceId) throw new Error('No workspace selected');
      try {
        const doc = await api.createDocument(title, workspaceId);
        set({ documents: [doc, ...get().documents] });
        return doc;
      } catch (error) {
        if (!handleAuthError(error)) {
          set({ error: error instanceof Error ? error.message : 'Failed to create document' });
        }
        throw error;
      }
    },
    async updateDocument(id, input) {
      const updated = await api.updateDocument(id, input);
      set({ documents: get().documents.map((doc) => (doc.id === id ? updated : doc)) });
      return updated;
    },
    async createTask(title, description, status, priority) {
      const board = get().boards[0];
      const workspaceId = get().workspaceId;
      if (!board || !workspaceId) return;
      await api.createTask({ title, description, status, priority, boardId: board.id });
      const boards = await api.boards(workspaceId);
      set({ boards });
    },
    async moveTask(taskId, status, order) {
      const previous = get().boards;
      const workspaceId = get().workspaceId;
      if (!workspaceId) return;
      set({ boards: moveTaskLocally(previous, taskId, status, order) });
      try {
        await api.moveTask(taskId, status, order);
        const boards = await api.boards(workspaceId);
        set({ boards });
      } catch (error) {
        if (!handleAuthError(error)) {
          set({ boards: previous, error: error instanceof Error ? error.message : 'Failed to move task' });
        }
      }
    },
  };
});

function moveTaskLocally(boards: Board[], taskId: string, status: TaskStatus, order: number): Board[] {
  return boards.map((board) => {
    let moved: Task | undefined;
    const columns = board.columns.map((column) => {
      const tasks = column.tasks.filter((task) => {
        if (task.id === taskId) {
          moved = { ...task, status };
          return false;
        }
        return true;
      });
      return { ...column, tasks };
    });

    if (!moved) return board;

    const movedTask = moved;

    return {
      ...board,
      columns: columns.map((column) => {
        if (column.id !== status) return column;
        const tasks = [...column.tasks];
        tasks.splice(Math.min(order, tasks.length), 0, movedTask);
        return { ...column, tasks: tasks.map((task, index) => ({ ...task, order: index })) };
      }),
    };
  });
}
