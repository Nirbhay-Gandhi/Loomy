/* ============================================================
   persist.ts — the mock world survives reloads.

   WHY THIS EXISTS
   Before 0.8.1 the whole mock "backend" (WORKSPACES / TREES /
   PAGES) lived only in JS module memory, so every reload —
   refresh, a Chrome tab the Memory Saver discarded after some
   idle time, a dev-server restart — threw away every workspace
   and edit. That turned any reload into "the app lost my work",
   and deep links into dead ends (the URL named a page that no
   longer existed). Real apps don't have this problem because
   their data lives on a server; until the real backend arrives,
   localStorage plays that role.

   HOW IT WORKS
   mockData.ts seeds the world, then hands the three live
   structures to initWorld():
     • first visit  → returns 'seeded', caller seeds template
       bodies, snapshot saved immediately;
     • any later load → 'restored': the saved snapshot REPLACES
       the seed contents (in place — every importer keeps the
       same object references).
   From then on every mockApi mutation calls scheduleSave() —
   debounced, plus a pagehide / tab-hidden safety net so nothing
   is lost even if the tab is killed mid-debounce.

   RESET: the avatar menu ("Reset demo data") calls
   resetDemoWorld() — drop the key, reload, fresh seed.

   The storage key carries a version (loomy-demo-v1). If a future
   schema changes the shapes, bump WORLD_VERSION and old snapshots
   are ignored automatically.
   ============================================================ */
import type { PagesMap, TreeNode, WorkspacesMap } from '../types';

const KEY = 'loomy-demo-v1';
/* 0.9.0: page bodies changed format (contenteditable -> BlockNote external
   HTML), so snapshots saved by older versions would edit badly. Bumping the
   world version drops them once — the freshly migrated seeds take over, and
   "Reset demo data" in the avatar menu has the same effect any time.
   0.9.2: the demo world changed SHAPE (one empty workspace, no pages), so
   old snapshots (4 workspaces, dozens of pages) are dropped the same way. */
const WORLD_VERSION = 3;
const SAVE_DEBOUNCE_MS = 600;

interface SavedWorld {
  v: number;
  savedAt: string;
  workspaces: WorkspacesMap;
  trees: Record<string, TreeNode[]>;
  pages: PagesMap;
}

/** The live structures handed over by mockData — kept here so
    mockApi can schedule saves without passing anything around. */
let world: {
  ws: WorkspacesMap;
  trees: Record<string, TreeNode[]>;
  pages: PagesMap;
} | null = null;

let saveTimer: number | undefined;

function saveNow(): void {
  if (!world) return;
  const snap: SavedWorld = {
    v: WORLD_VERSION,
    savedAt: new Date().toISOString(),
    workspaces: world.ws,
    trees: world.trees,
    pages: world.pages,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(snap));
  } catch {
    /* storage full or unavailable — the demo still works, it just
       won't survive reloads; warn once per attempt in the console */
    console.warn('[Loomy] could not persist demo data (localStorage unavailable or full)');
  }
}

/** Debounced save — safe to call on EVERY keystroke. */
export function scheduleSave(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, SAVE_DEBOUNCE_MS);
}

/** Wipe the snapshot and reload — back to the pristine seed.
    Detach the world FIRST: the reload this triggers fires pagehide,
    and without this the pagehide safety net would re-save the very
    world we just deleted — the reset would silently undo itself. */
export function resetDemoWorld(): void {
  world = null; // pagehide / visibilitychange saves become no-ops
  window.clearTimeout(saveTimer);
  try { localStorage.removeItem(KEY); } catch { /* nothing to wipe */ }
  window.location.reload();
}

/** Replace the contents of a mutable map IN PLACE (callers hold the
    same reference, so every import keeps pointing at the live data). */
function replaceContents(target: Record<string, unknown>, from: unknown): void {
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, from as Record<string, unknown>);
}

/**
 * Hand the three live structures over and try to restore the last
 * snapshot. Returns 'restored' when a valid snapshot was loaded
 * (mockData then SKIPS template body seeding — saved bodies win),
 * 'seeded' on the first visit or when nothing valid was stored.
 */
export function initWorld(
  ws: WorkspacesMap,
  trees: Record<string, TreeNode[]>,
  pages: PagesMap,
): 'seeded' | 'restored' {
  world = { ws, trees, pages };

  /* safety nets: save whatever is pending when the tab goes away */
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });

  let status: 'seeded' | 'restored' = 'seeded';
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as SavedWorld;
      const ok =
        saved &&
        saved.v === WORLD_VERSION &&
        saved.workspaces && typeof saved.workspaces === 'object' &&
        saved.trees && typeof saved.trees === 'object' &&
        saved.pages && typeof saved.pages === 'object';
      if (ok) {
        replaceContents(ws, saved.workspaces);
        replaceContents(trees, saved.trees);
        replaceContents(pages, saved.pages);
        status = 'restored';
      }
    }
  } catch {
    /* corrupt snapshot — ignore it, the fresh seed below takes over */
    status = 'seeded';
  }

  saveNow(); // first visit: persist the seed; restored: refresh the timestamp
  return status;
}
