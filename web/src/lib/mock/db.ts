/* ───────────────────────────────────────────────────────────────────────────
 * The mock database. Realistic fixture data (same workspaces and page tree
 * as the prototype) kept in memory at module level. lib/api.ts reads and
 * writes this exactly like a server would.
 *
 * When FastAPI is live, this whole file is DELETED — nothing else changes.
 * ─────────────────────────────────────────────────────────────────────────── */

import type { MicroApp, Page, PageContent, User, Workspace } from "../../types";

export const mockUser: User = {
  id: "user-1",
  email: "you@example.com",
  display_name: "You",
  avatar_url: null,
};

/* ENH 2 — trimmed: exactly ONE workspace with ZERO pages. */
export const mockWorkspaces: Workspace[] = [
  {
    id: "ws-dsa",
    name: "DSA",
    group_name: "Study",
    icon: "🧩",
    description: "A fresh, empty workspace",
    position: 0,
    page_count: 0, // computed in api.ts
  },
];

export const mockPages: Page[] = [];

export const mockContents: PageContent[] = [];

export const mockMicroApps: MicroApp[] = [
  {
    id: "app-tracker",
    name: "DSA Question Tracker",
    description: "Table of questions with difficulty/status filters and revision alerts",
    entry_url: "https://dsa-tracker.vercel.app",
    hosting_provider: "vercel",
  },
  {
    id: "app-graph",
    name: "BFS/DFS Visualizer",
    description: "Animated graph traversal with step controls",
    entry_url: "https://bfs-dfs-viz.vercel.app",
    hosting_provider: "vercel",
  },
  {
    id: "app-apps",
    name: "Applications Tracker",
    description: "Job applications with statuses and follow-up dates",
    entry_url: "https://applications-tracker.vercel.app",
    hosting_provider: "vercel",
  },
];

/** page_embeds: embed page id -> micro-app id. */
export const mockEmbeds: Record<string, string> = {
  "p-dsa-2": "app-tracker",
  "p-dsa-3-1": "app-graph",
  "p-work-1": "app-apps",
};

/** Fresh id for created rows (stand-in for Postgres gen_random_uuid). */
export let mockIdCounter = 100;
export function nextId(prefix: string): string {
  mockIdCounter += 1;
  return `${prefix}-${mockIdCounter}`;
}
