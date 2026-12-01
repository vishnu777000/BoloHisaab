const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken(): string | null {
  return localStorage.getItem('bh_dash_token');
}

export function setSession(token: string, refreshToken?: string) {
  localStorage.setItem('bh_dash_token', token);
  if (refreshToken) localStorage.setItem('bh_dash_refresh', refreshToken);
}

export function clearSession() {
  localStorage.removeItem('bh_dash_token');
  localStorage.removeItem('bh_dash_refresh');
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `Request failed (${res.status})`);
  }
  return (body?.data ?? body) as T;
}
