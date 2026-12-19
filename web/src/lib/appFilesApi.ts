/* ============================================================
   appFilesApi.ts — additive mock "backend" calls for file-based
   micro-apps.

   IMPORTANT: the existing mock backend files (lib/mockApi.ts,
   lib/mockData.ts, lib/persist.ts) stay byte-for-byte untouched
   until the real backend exists. This module adds the extra
   endpoints file-based apps need, following the exact same
   conventions:
     • async Promise API with a small fake latency
     • synchronous writes into the live PAGES map (scheduleSave
       from persist.ts persists the page's `app` object — including
       embedded files — with the rest of the mock world)
     • the CREATE path reuses mockApi.createAppPage for page/tree
       creation and then attaches the file source to the new page

   Real-backend replacement later: swap these bodies for fetch()
   calls; components only know the hooks in queries.ts.
   ============================================================ */
import type { AppFile, AppSource } from '../types';
import { PAGES } from './mockData';
import { createAppPage } from './mockApi';
import { scheduleSave } from './persist';
import { normalizeAppPath, resolveEntry } from './appFiles';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function cleanFiles(files: AppFile[]): AppFile[] {
  return files.map((f) => ({ path: normalizeAppPath(f.path), content: f.content }));
}

/**
 * POST /api/workspaces/:id/pages (ty=app, source=files) — create an
 * in-page file micro-app. Reuses the untouched mockApi.createAppPage
 * for page + tree insertion, then attaches the embedded source files
 * and the explicit `source: 'files'` flag.
 */
export async function createFileAppPage(
  wsId: string,
  parentId: string | null,
  input: {
    n: string;
    desc: string;
    host?: string;
    store: string;
    files: AppFile[];
    entry?: string;
  },
): Promise<{ id: string; page: (typeof PAGES)[string] }> {
  const { id } = await createAppPage(wsId, parentId, {
    n: input.n,
    url: '',
    desc: input.desc,
    host: 'In-page',
    store: input.store,
  });
  const p = PAGES[id];
  if (p) {
    const files = cleanFiles(input.files);
    const entry = resolveEntry(files, input.entry) ?? '';
    p.app = {
      source: 'files',
      url: '',
      desc: input.desc,
      host: 'In-page',
      store: input.store,
      files,
      entry,
    };
    scheduleSave();
  }
  await delay(80);
  return { id, page: PAGES[id] };
}

/**
 * PUT /api/pages/:id/app-files — replace an app page's embedded files
 * and entry file. Synchronous write + scheduleSave, like every mock
 * mutation; cloned arrays make React/state snapshots predictable.
 */
export async function saveAppFiles(
  pageId: string,
  files: AppFile[],
  entry?: string,
): Promise<void> {
  const p = PAGES[pageId];
  if (!p || p.ty !== 'app') return;
  const clean = cleanFiles(files);
  const finalEntry = resolveEntry(clean, entry) ?? '';
  p.app = {
    ...(p.app ?? { url: '' }),
    source: 'files',
    url: '',
    host: 'In-page',
    files: clean,
    entry: finalEntry,
  };
  p.recent = 'just now';
  scheduleSave();
  await delay(80);
}

/**
 * PATCH /api/pages/:id/app (file-aware) — save the App settings modal
 * for an app that has (or is switching to) embedded files WITHOUT
 * dropping its `files` / `entry` (mockApi.saveAppSettings replaces the
 * whole app object, so the URL-only flow keeps using that untouched
 * function; queries.ts picks the right one).
 */
export async function saveAppSettingsWithFiles(
  pageId: string,
  input: {
    n: string;
    source: AppSource;
    url: string;
    desc: string;
    host: string;
    store: string;
  },
): Promise<void> {
  const p = PAGES[pageId];
  if (!p) return;
  p.t = input.n;
  const prev = p.app ?? { url: '' };
  if (input.source === 'files') {
    p.app = {
      ...prev,
      source: 'files',
      url: '',
      desc: input.desc,
      host: 'In-page',
      store: input.store,
    };
  } else {
    p.app = {
      ...prev,
      source: 'url',
      url: input.url,
      desc: input.desc,
      host: input.host,
      store: input.store,
    };
  }
  p.recent = 'just now';
  scheduleSave();
  await delay(80);
}
