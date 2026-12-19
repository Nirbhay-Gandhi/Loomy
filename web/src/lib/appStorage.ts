/* ============================================================
   appStorage.ts — parent side of file-based micro-apps'
   sandboxed localStorage bridge.

   File-based apps run in an opaque-origin iframe (no
   allow-same-origin), so the browser's real localStorage throws
   SecurityError inside them. To still let a pure HTML/JS app
   keep its own data across reloads, the injected runtime shim
   holds a synchronous in-memory map and posts each mutation to
   its parent. The parent (AppView) validates the message source
   and app id, then persists it here under a dedicated namespace
   keyed by page id.

   This is deliberately OUTSIDE the mock database files
   (mockApi.ts / mockData.ts / persist.ts stay byte-for-byte
   unchanged): app runtime data is not part of PageInfo, it is a
   per-app browser-side key. The parent never lets an app read or
   write anything outside its own namespace.
   ============================================================ */

const KEY_PREFIX = 'loomy-appdata-v1:';
/** Limits shared with the injected runtime's standalone localStorage
    fallback (microAppRuntime.ts) so a tab opened outside the sandbox
    enforces the same bounds as the iframe bridge. */
export const APP_STORAGE_LIMITS = {
  maxKeyChars: 512,
  maxValueChars: 200_000,
  maxTotalChars: 450_000,
} as const;
const MAX_KEY_CHARS = APP_STORAGE_LIMITS.maxKeyChars;
const MAX_VALUE_CHARS = APP_STORAGE_LIMITS.maxValueChars;
const MAX_TOTAL_CHARS = APP_STORAGE_LIMITS.maxTotalChars;

export type AppStorageOp =
  | { op: 'set'; key: string; value: string }
  | { op: 'remove'; key: string }
  | { op: 'clear' };

function keyFor(pageId: string): string {
  return KEY_PREFIX + pageId;
}

/** Read one app's persisted storage snapshot (never throws). */
export function loadAppStorage(pageId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(keyFor(pageId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    let total = 0;
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v !== 'string') continue;
      if (k.length > MAX_KEY_CHARS || v.length > MAX_VALUE_CHARS) continue;
      if (total + k.length + v.length > MAX_TOTAL_CHARS) continue;
      out[k] = v;
      total += k.length + v.length;
    }
    return out;
  } catch {
    return {};
  }
}

function saveAppStorage(pageId: string, data: Record<string, string>): void {
  try {
    localStorage.setItem(keyFor(pageId), JSON.stringify(data));
  } catch {
    console.warn('[Loomy] could not persist micro-app data (localStorage unavailable or full)');
  }
}

/** Apply one validated mutation from an app iframe's storage shim.
    Returns silently on malformed / over-limit messages. */
export function applyAppStorageOp(pageId: string, op: AppStorageOp): void {
  const data = loadAppStorage(pageId);
  if (op.op === 'clear') {
    clearAppStorage(pageId);
    return;
  }
  if (typeof op.key !== 'string' || op.key.length === 0 || op.key.length > MAX_KEY_CHARS) return;
  if (op.op === 'remove') {
    if (!(op.key in data)) return;
    delete data[op.key];
  } else {
    if (typeof op.value !== 'string' || op.value.length > MAX_VALUE_CHARS) return;
    let total = 0;
    for (const [k, v] of Object.entries(data)) {
      if (k === op.key) continue;
      total += k.length + v.length;
    }
    if (total + op.key.length + op.value.length > MAX_TOTAL_CHARS) return;
    data[op.key] = op.value;
  }
  saveAppStorage(pageId, data);
}

/** Wipe one app's runtime data (used by AppView's Clear data action). */
export function clearAppStorage(pageId: string): void {
  try {
    localStorage.removeItem(keyFor(pageId));
  } catch {
    /* storage unavailable — nothing to clear */
  }
}
