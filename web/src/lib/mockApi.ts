/* ============================================================
   mockApi.ts — "fake backend".
   Each function returns a Promise that resolves after a small
   delay, exactly like a real HTTP request would. Components call
   these through the hooks in features/.../queries.ts and never
   import this file directly.

   Later: replace the bodies with real `fetch('/api/...')` calls
   (Supabase / FastAPI). No component code changes.

   One mock-world rule that will survive the real backend:
   WRITES HAPPEN SYNCHRONOUSLY, the delay only fakes network
   latency. That way a fast tab switch right after a keystroke can
   never lose the last edit (the write is already in the store).
   ============================================================ */
import type { PageInfo, TreeNode, WorkspacesMap, Workspace, WsColor, PdfEmbed } from '../types';
import {
  hasChildren, htmlToText, insertUnder, newPageId, PAGES, removeFromTree,
  todayLabel, TREES, WORKSPACES,
} from './mockData';
import { scheduleSave } from './persist';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET /api/workspaces — all workspaces (for home page + dropdowns).
    Returns a deep COPY: a real HTTP response is a fresh JSON snapshot on
    every call, and a new object reference is what makes TanStack Query
    notify subscribers (the mock store mutates the SAME map in place —
    returning it as-is would let structural sharing hide the change). */
export async function fetchWorkspaces(): Promise<WorkspacesMap> {
  await delay(250);
  return structuredClone(WORKSPACES);
}

/** GET /api/workspaces/:id/tree — the sidebar page tree of one workspace.
    Returns a deep COPY: a real HTTP response is a fresh JSON snapshot on
    every call, and a new object reference is what makes TanStack Query
    notify subscribers (the mock store below mutates arrays in place). */
export async function fetchWorkspaceTree(wsId: string): Promise<TreeNode[]> {
  await delay(150);
  return structuredClone(TREES[wsId] ?? []);
}

/**
 * POST /api/workspaces/:id/pages — create an empty note page.
 * Mutates the mock store (later: a real HTTP POST) and returns
 * the new id — the caller navigates to /w/:wsId/:id.
 */
export async function createPage(wsId: string, parentId: string | null): Promise<{ id: string; page: PageInfo }> {
  await delay(180);
  let id = newPageId();
  while (PAGES[id]) id = newPageId(); // paranoia: ids must stay unique
  PAGES[id] = { t: 'Untitled', ws: wsId, ty: 'note', body: '', when: todayLabel(), recent: 'just now' };
  const node: TreeNode = { id };
  const tree = (TREES[wsId] = TREES[wsId] ?? []);
  if (!parentId || !insertUnder(tree, parentId, node)) tree.push(node);
  scheduleSave(); // persistence: the new page survives reloads
  return { id, page: PAGES[id] };
}

/**
 * POST /api/workspaces/:id/pages (ty=app) — create a MICRO-APP page (0.10.0).
 * The design doc's generate-isolate-register-embed loop, mock edition: the
 * app itself is an ordinary interactive page deployed on its OWN origin;
 * Loomy registers only the thin metadata (registry row + page_embeds row
 * collapsed into one mock object) and embeds the entry URL in a sandboxed
 * iframe (see AppView — the §4.5 rendering contract is law). Notes never
 * touch this path, and app pages never get a note body.
 */
export async function createAppPage(
  wsId: string,
  parentId: string | null,
  input: { n: string; url: string; desc: string; host: string; store: string },
): Promise<{ id: string; page: PageInfo }> {
  await delay(200);
  let id = newPageId();
  while (PAGES[id]) id = newPageId();
  PAGES[id] = {
    t: input.n, ws: wsId, ty: 'app', body: '', when: todayLabel(), recent: 'just now',
    app: { url: input.url, desc: input.desc, host: input.host, store: input.store },
  };
  const node: TreeNode = { id };
  const tree = (TREES[wsId] = TREES[wsId] ?? []);
  if (!parentId || !insertUnder(tree, parentId, node)) tree.push(node);
  scheduleSave();
  return { id, page: PAGES[id] };
}

/**
 * POST /api/workspaces/:id/pages (ty=pdf) — create a PDF reader page.
 * The PDF file is stored as base64 in the mock world; real backend will
 * use object storage (Supabase).
 */
export async function createPdfPage(
  wsId: string,
  parentId: string | null,
  input: { n: string; pdf: PdfEmbed },
): Promise<{ id: string; page: PageInfo }> {
  await delay(200);
  let id = newPageId();
  while (PAGES[id]) id = newPageId();
  PAGES[id] = {
    t: input.n, ws: wsId, ty: 'pdf', body: '', when: todayLabel(), recent: 'just now',
    pdf: input.pdf,
  };
  const node: TreeNode = { id };
  const tree = (TREES[wsId] = TREES[wsId] ?? []);
  if (!parentId || !insertUnder(tree, parentId, node)) tree.push(node);
  scheduleSave();
  return { id, page: PAGES[id] };
}

/**
 * PATCH /api/pages/:id/app — save a micro-app page's registration (0.10.0).
 * The app page's "settings": rename (title = registry name) + the thin
 * embed metadata. Synchronous write like every mock mutation; the tab's
 * dirty state is the caller's business (useSaveAppSettings).
 */
export async function saveAppSettings(
  pageId: string,
  input: { n: string; url: string; desc: string; host: string; store: string },
): Promise<void> {
  const p = PAGES[pageId];
  if (!p) return;
  p.t = input.n;
  p.app = { url: input.url, desc: input.desc, host: input.host, store: input.store };
  p.recent = 'just now';
  scheduleSave();
  await delay(80);
}

/** PATCH /api/pages/:id — rename (fires while typing the title).
    The write is synchronous; the delay only fakes latency. */
export async function renamePage(pageId: string, title: string): Promise<void> {
  if (PAGES[pageId]) {
    PAGES[pageId].t = title;
    scheduleSave(); // fires per keystroke — debounced in persist.ts
  }
  await delay(60);
}

/**
 * PUT /api/pages/:id/content — save the note body. Called on every
 * input event while editing (the design doc's "autosave every
 * keystroke" model — the save chip only visualizes it).
 * Synchronous write, delayed resolve, same as renamePage.
 */
export async function savePageBody(pageId: string, html: string): Promise<void> {
  if (PAGES[pageId]) {
    PAGES[pageId].body = html;
    scheduleSave(); // fires per keystroke — debounced in persist.ts
  }
  await delay(60);
}

/* ---------- the "no empty pages" rule (user rule, kept forever) ----------
   A page counts as EMPTY when its title is still Untitled/blank AND
   its body has no text. Empty pages are never kept — leaving one
   (navigating away, closing the tab, switching workspace) discards
   it instead of littering the tree with "Untitled" shells. A page
   with children is never empty: the structure was deliberate.
   0.10.0 — app pages: the "content" of a micro-app page is its embed
   registration, not a body. A REGISTERED app (entry URL set) is never
   empty; an unregistered one falls back to the Untitled check.
   PDF pages: a PDF page with an embedded file is never empty. */

/** Is this page an empty shell? Synchronous check against the store. */
export function pageIsEmpty(pageId: string): boolean {
  const p = PAGES[pageId];
  if (!p) return false;
  if (p.ty === 'app') {
    if (p.app?.url) return false;            // registered app = real content
    if (hasChildren(TREES[p.ws] ?? [], pageId)) return false;
    const t = p.t.trim();
    return t === '' || t.toLowerCase() === 'untitled';
  }
  if (p.ty === 'pdf') {
    if (p.pdf?.fileBase64) return false;     // has embedded PDF = real content
    if (hasChildren(TREES[p.ws] ?? [], pageId)) return false;
    const t = p.t.trim();
    return t === '' || t.toLowerCase() === 'untitled';
  }
  const title = p.t.trim();
  if (title !== '' && title.toLowerCase() !== 'untitled') return false; // real title
  if (htmlToText(p.body ?? '')) return false;                           // real body
  if (hasChildren(TREES[p.ws] ?? [], pageId)) return false;             // has children
  return true;
}

/** DELETE /api/pages/:id — but only an empty one. Returns whether the
    page was actually discarded (callers toast only when it was). */
export async function deletePageIfEmpty(pageId: string): Promise<boolean> {
  const p = PAGES[pageId];
  if (!p || !pageIsEmpty(pageId)) return false;
  const ws = p.ws; // capture before the delete
  delete PAGES[pageId];
  removeFromTree(TREES[ws] ?? [], pageId);
  scheduleSave();
  await delay(80);
  return true;
}

/** DELETE /api/pages/:id — unconditional (0.9.1). Used ONLY by Cancel on a
    brand-new page (still inside its first edit session): cancelling a page
    that was never published abandons the whole page, typed content or not.
    Existing pages never go through here — Cancel restores their snapshot. */
export async function deletePage(pageId: string): Promise<void> {
  const p = PAGES[pageId];
  if (!p) return;
  const ws = p.ws; // capture before the delete
  delete PAGES[pageId];
  removeFromTree(TREES[ws] ?? [], pageId);
  scheduleSave();
  await delay(80);
}

/**
 * POST /api/workspaces — create a workspace from the new-workspace
 * form: name, group (Study / Career / Personal), icon, color, description.
 * The tree starts empty; the caller navigates into the fresh space.
 */
export async function createWorkspace(input: {
  n: string; ic: string; c: WsColor; grp: string; desc: string;
}): Promise<{ id: string; ws: Workspace }> {
  await delay(200);
  const id = 'ws' + Date.now().toString(36);
  const ws: Workspace = {
    id, n: input.n, ic: input.ic, c: input.c, grp: input.grp,
    upd: 'just now', when: todayLabel(),
    desc: input.desc || 'A fresh workspace — add pages and micro-apps with the Create button.',
    wel: `A fresh space for <b>${input.n}</b>. Use <b>Create &rarr; Page</b> to start a note, or <b>Create &rarr; App</b> to embed a micro-app.`,
  };
  WORKSPACES[id] = ws;
  TREES[id] = [];
  scheduleSave();
  return { id, ws };
}
