// Pure helpers for updater.mjs, kept free of Electron so they can be tested in Node.
export const TAG_PREFIX = 'desktop-v';

// "desktop-v2.18.7" -> "2.18.7"; anything else -> null.
export function versionFromTag(tag) {
  if (typeof tag !== 'string' || !tag.startsWith(TAG_PREFIX)) return null;
  const version = tag.slice(TAG_PREFIX.length);
  return /^\d+(\.\d+)*$/.test(version) ? version : null;
}

// True when `candidate` is a later dotted version than `current`.
export function isNewer(candidate, current) {
  const a = String(candidate).split('.').map(Number), b = String(current).split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x !== y) return x > y;
  }
  return false;
}

// Which way this copy updates itself.
export function updateMode({ platform, env = {}, packaged }) {
  if (!packaged) return 'none';
  if (platform === 'win32' && !env.PORTABLE_EXECUTABLE_DIR) return 'install';
  return 'notify';
}
