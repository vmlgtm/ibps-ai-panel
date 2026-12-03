/**
 * Mobile-safe active session storage helpers.
 *
 * Writes to sessionStorage primarily and mirrors reasonably sized payloads to
 * localStorage so mobile browser tab eviction or PWA relaunches do not lose
 * an active interview profile, dossier, or completed transcript.
 */

const LOCAL_PREFIX = 'merit_active_';
const MAX_LOCAL_MIRROR_CHARS = 600_000;

export function setActiveSessionItem(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore sessionStorage quota/access errors
  }

  try {
    if (value.length <= MAX_LOCAL_MIRROR_CHARS) {
      localStorage.setItem(`${LOCAL_PREFIX}${key}`, value);
    }
  } catch {
    // Ignore localStorage quota/access errors
  }
}

export function getActiveSessionItem(key: string): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const fromSession = sessionStorage.getItem(key);
    if (fromSession !== null) {
      return fromSession;
    }
  } catch {
    // Fall through to localStorage fallback
  }

  try {
    const fromLocal = localStorage.getItem(`${LOCAL_PREFIX}${key}`);
    if (fromLocal !== null) {
      try {
        sessionStorage.setItem(key, fromLocal);
      } catch {}
      return fromLocal;
    }
  } catch {
    // Ignore localStorage access errors
  }

  return null;
}

export function removeActiveSessionItem(key: string): void {
  if (typeof window === 'undefined') return;

  try {
    sessionStorage.removeItem(key);
  } catch {}

  try {
    localStorage.removeItem(`${LOCAL_PREFIX}${key}`);
  } catch {}
}
