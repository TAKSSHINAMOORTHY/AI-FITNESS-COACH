export async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json();
    const token = data?.token as string | undefined;
    if (token) {
      localStorage.setItem('token', token);
      return token;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchWithAuth(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem('token');
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  // Always include cookies for refresh
  const resp = await fetch(input, { ...init, headers, credentials: 'include' });
  if (resp.status !== 401) return resp;

  // Try refresh once
  const newToken = await refreshAccessToken();
  if (!newToken) return resp;

  const retryHeaders = new Headers(init.headers || {});
  retryHeaders.set('Authorization', `Bearer ${newToken}`);
  return fetch(input, { ...init, headers: retryHeaders, credentials: 'include' });
}
