'use client';

const DEVICE_ID_KEY = 'merit_device_id';
const DEVICE_COOKIE_NAME = 'merit_device_id';

/**
 * Returns a stable per-browser device identifier stored in localStorage and a
 * first-party cookie, used alongside server IP checks for duplicate-trial protection.
 */
export function getOrCreateClientDeviceId(): string {
  if (typeof window === 'undefined') return '';

  let existing = '';
  try {
    existing = localStorage.getItem(DEVICE_ID_KEY)?.trim() || '';
  } catch {
    // Ignore storage access errors
  }

  if (!existing) {
    const match = document.cookie.match(/(?:^|;\s*)merit_device_id=([^;]+)/);
    if (match?.[1]) {
      existing = decodeURIComponent(match[1]).trim();
    }
  }

  if (!existing || existing.length < 12) {
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
    existing = randomPart;
  }

  try {
    localStorage.setItem(DEVICE_ID_KEY, existing);
  } catch {
    // Ignore storage quota/access errors
  }

  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${DEVICE_COOKIE_NAME}=${encodeURIComponent(existing)}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie errors
  }

  return existing;
}
