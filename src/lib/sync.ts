import { fetchWithAuth } from './auth';

const PENDING_PROFILE_KEY = 'pendingProfileUpdate';

type UserRecord = Record<string, unknown>;

export async function trySyncProfile(): Promise<boolean> {
  try {
    // Quick health check: if backend is down, skip sync
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2000);
      await fetch('/api/health', { signal: ctrl.signal });
      clearTimeout(t);
    } catch {
      return false;
    }
    const raw = localStorage.getItem(PENDING_PROFILE_KEY);
    if (!raw) return false;
    const payload = JSON.parse(raw);
    const res = await fetchWithAuth('/api/user/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return false;
  const data = (await res.json()) as { user?: UserRecord };
    // Merge returned user to local userData
    try {
      const existing = localStorage.getItem('userData');
      const existingObj = existing ? (JSON.parse(existing) as UserRecord) : {};
      const merged: UserRecord = { ...existingObj, ...(data.user || {}) };
      localStorage.setItem('userData', JSON.stringify(merged));
    } catch (e) {
      console.warn('Failed merging userData during sync');
    }
    localStorage.removeItem(PENDING_PROFILE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function queueProfileForSync(payload: unknown) {
  try {
    localStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Failed to queue profile for sync');
  }
}
