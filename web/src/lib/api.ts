/* ───────────────────────────────────────────────────────────────────────────
 * api.ts — the single door to "the server".
 *
 * Today every function is implemented against the in-memory mock
 * (lib/mock/db.ts) with realistic latency. Each function's comment names the
 * REST endpoint it becomes when FastAPI is live (design doc, Table 6) —
 * swapping the mock for fetch() is then a change INSIDE this file only.
 *
 * Components never import this file directly; they go through the
 * feature hooks (the queries.ts in each feature folder). That rule is what makes the mock
 * invisible to the UI.
 * ─────────────────────────────────────────────────────────────────────────── */

import {
  mockContents,
  mockEmbeds,
  mockMicroApps,
  mockPages,
  mockUser,
  mockWorkspaces,
  nextId,
} from "./mock/db";
import type {
  MicroApp,
  Page,
  PageContent,
  PageInput,
  PagePatch,
  User,
  Workspace,
  WorkspaceInput,
} from "../types";

/** Simulated network latency, so the UI exercises its real loading states. */
const delay = (ms = 200 + Math.random() * 300) => new Promise((r) => setTimeout(r, ms));

/** A copy leaves the "server", like JSON over HTTP — never the live object. */
const clone = <T>(value: T): T => structuredClone(value);

/* ── Auth ──────────────────────────────────────────────────────────────── */

// GET /api/v1/auth/me — provisions the users row on first verified request
export async function getMe(): Promise<User> {
  await delay();
  return clone(mockUser);
}

/* ── Workspaces ────────────────────────────────────────────────────────── */

// GET /api/v1/workspaces — list, with computed page counts
export async function listWorkspaces(): Promise<Workspace[]> {
  await delay();
  return clone(
    mockWorkspaces
      .map((w) => ({
        ...w,
        page_count: mockPages.filter((p) => p.workspace_id === w.id).length,
      }))
      .sort((a, b) => a.position - b.position),
  );
}

// POST /api/v1/workspaces — create from the form (name, icon, description)
export async function createWorkspace(input: WorkspaceInput): Promise<Workspace> {
  await delay();
  const ws: Workspace = {
    id: nextId("ws"),
    name: input.name,
    group_name: input.group_name ?? null,
    icon: input.icon,
    description: input.description ?? null,
    position: mockWorkspaces.length,
    page_count: 0,
  };
  mockWorkspaces.push(ws);
  return clone(ws);
}

/* ── Pages (the tree) ─────────────────────────────────────────────────── */

// GET /api/v1/workspaces/{id}/pages — the whole tree as a FLAT list
// (in production this is one recursive CTE; the client rebuilds nesting)
export async function listPages(workspaceId: string): Promise<Page[]> {
  await delay();
  return clone(mockPages.filter((p) => p.workspace_id === workspaceId));
}

// POST /api/v1/pages — create a note or embed page under a parent
export async function createPage(input: PageInput): Promise<Page> {
  await delay();
  const siblings = mockPages.filter(
    (p) => p.workspace_id === input.workspace_id && p.parent_id === input.parent_id,
  );
  const page: Page = {
    id: nextId("p"),
    workspace_id: input.workspace_id,
    parent_id: input.parent_id,
    title: input.title,
    page_type: input.page_type,
    icon: null,
    is_favorite: false,
    position: siblings.length,
  };
  mockPages.push(page);
  if (page.page_type === "note" && !mockContents.some((c) => c.page_id === page.id)) {
    mockContents.push({
      page_id: page.id,
      md_content: `# ${input.title}\n\nStart typing — autosave is on.\n`,
      updated_at: new Date().toISOString(),
    });
  }
  return clone(page);
}

// PATCH /api/v1/pages/{id} — rename, favourite, move
export async function updatePage(pageId: string, patch: PagePatch): Promise<Page> {
  await delay();
  const page = mockPages.find((p) => p.id === pageId);
  if (!page) throw new Error(`Page ${pageId} not found`);
  Object.assign(page, patch);
  return clone(page);
}

// DELETE /api/v1/pages/{id} — soft delete (descendants cascade server-side)
export async function deletePage(pageId: string): Promise<void> {
  await delay();
  const page = mockPages.find((p) => p.id === pageId);
  if (!page) throw new Error(`Page ${pageId} not found`);
  // mock: remove the page and its whole subtree
  const doomed = new Set<string>([pageId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of mockPages) {
      if (p.parent_id && doomed.has(p.parent_id) && !doomed.has(p.id)) {
        doomed.add(p.id);
        grew = true;
      }
    }
  }
  for (const id of doomed) {
    const i = mockPages.findIndex((p) => p.id === id);
    if (i >= 0) mockPages.splice(i, 1);
    const c = mockContents.findIndex((x) => x.page_id === id);
    if (c >= 0) mockContents.splice(c, 1);
  }
}

/* ── Content ──────────────────────────────────────────────────────────── */

// GET /api/v1/pages/{id}/content — markdown body for the editor
export async function getPageContent(pageId: string): Promise<PageContent> {
  await delay();
  let content = mockContents.find((c) => c.page_id === pageId);
  if (!content) {
    // lazily provision an empty body (like the API would on first open)
    content = { page_id: pageId, md_content: "", updated_at: new Date().toISOString() };
    mockContents.push(content);
  }
  return clone(content);
}

// PUT /api/v1/pages/{id}/content — the autosave target (debounced by the UI)
export async function savePageContent(pageId: string, mdContent: string): Promise<PageContent> {
  await delay(150);
  const content = mockContents.find((c) => c.page_id === pageId);
  if (!content) throw new Error(`Page ${pageId} not found`);
  content.md_content = mdContent;
  content.updated_at = new Date().toISOString();
  return clone(content);
}

/* ── Micro-apps ────────────────────────────────────────────────────────── */

// GET /api/v1/micro-apps — the registry
export async function listMicroApps(): Promise<MicroApp[]> {
  await delay();
  return clone(mockMicroApps);
}

// GET /api/v1/pages/{id}/embed — which registered app this embed page runs
export async function getEmbed(pageId: string): Promise<MicroApp | null> {
  await delay();
  const appId = mockEmbeds[pageId];
  const app = mockMicroApps.find((a) => a.id === appId);
  return app ? clone(app) : null;
}

/* The api object: what the whole frontend imports. One name, one place —
 * when the backend is real, only this file changes. */
export const api = {
  getMe,
  listWorkspaces,
  createWorkspace,
  listPages,
  createPage,
  updatePage,
  deletePage,
  getPageContent,
  savePageContent,
  listMicroApps,
  getEmbed,
};
