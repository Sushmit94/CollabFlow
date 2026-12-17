import type {
  ApiResponse,
  AuthPayload,
  Board,
  CreateTaskInput,
  Document,
  Task,
  TaskStatus,
  UpdateDocumentInput,
  UpdateTaskInput,
  User,
  Workspace,
} from '@collabflow/types';

// Local dev points at the Fastify server directly; in production the browser
// uses same-origin public rewrites (/api/* -> server service).
const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '');
// Injected at runtime by the Vercel service binding declared in vercel.json.
// It is undefined during builds and in middleware, so only use it in functions.
const SERVER_URL = process.env.SERVER_URL?.replace(/\/$/, '');

const TOKEN_KEY = 'collabflow_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage can be unavailable (private mode); the session simply won't persist.
  }
}

export function clearToken() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function getApiBase(): string {
  const devFallback = process.env.NODE_ENV === 'development' ? 'http://localhost:4000' : '';
  if (typeof window !== 'undefined') {
    return PUBLIC_API_URL ?? devFallback;
  }
  return SERVER_URL ?? PUBLIC_API_URL ?? devFallback;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(`Unexpected response (${res.status}) from ${path} — ensure the API server is running.`, res.status);
  }
  const body = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !body.success) {
    throw new ApiError(body.error || body.message || 'Request failed', res.status);
  }
  return body.data as T;
}

export const api = {
  login(email: string, password: string) {
    return request<AuthPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  register(name: string, email: string, password: string) {
    return request<AuthPayload>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
  },
  me() {
    return request<User>('/api/auth/me');
  },
  workspaces() {
    return request<Workspace[]>('/api/workspaces');
  },
  documents(workspaceId: string) {
    return request<Document[]>(`/api/documents?workspaceId=${encodeURIComponent(workspaceId)}`);
  },
  document(id: string) {
    return request<Document>(`/api/documents/${id}`);
  },
  createDocument(title: string, workspaceId: string) {
    return request<Document>('/api/documents', {
      method: 'POST',
      body: JSON.stringify({ title, workspaceId }),
    });
  },
  updateDocument(id: string, input: UpdateDocumentInput) {
    return request<Document>(`/api/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  boards(workspaceId: string) {
    return request<Board[]>(`/api/boards?workspaceId=${encodeURIComponent(workspaceId)}`);
  },
  createTask(input: CreateTaskInput) {
    return request<Task>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateTask(id: string, input: UpdateTaskInput) {
    return request<Task>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  moveTask(taskId: string, newStatus: TaskStatus, newOrder: number) {
    return request<Task>('/api/tasks/move', {
      method: 'POST',
      body: JSON.stringify({ taskId, newStatus, newOrder }),
    });
  },
};
