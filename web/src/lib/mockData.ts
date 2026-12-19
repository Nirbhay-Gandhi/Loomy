/* ============================================================
   mockData.ts — the exact same data as the prototype (GLM_v4.html),
   just typed. When the real backend exists, this file dies and
   mockApi.ts starts calling the API instead — components won't change.
   ============================================================ */
import type { PageInfo, PagesMap, TreeNode, WorkspacesMap, WsColor } from '../types';
import { initWorld } from './persist';
import { PAGE_TEMPLATES } from './pageTemplates';

/* ---------- workspaces ----------
   0.9.2 (host-requested): the demo workspaces were stripped down to ONE
   empty workspace — the mock pages/trees are gone, so what you see is
   exactly what you create. New workspaces can still be added in-app
   (New workspace card / form), and the shape below is unchanged. */
export const WORKSPACES: WorkspacesMap = {
  dsa: {
    id: 'dsa', n: 'My Workspace', ic: 'menu_book', c: 'c-blue', grp: 'Personal', upd: 'just now', when: 'Dec 11, 2026',
    desc: 'Your personal space — pages, notes and micro-apps live here.',
    wel: 'This is your space. Use <b>Create</b> in the top bar (or the sidebar) to add your first page — every page opens as a tab and autosaves while you edit.',
  },
};

/* ---------- new-workspace form options (prototype WS_ICONS / WS_COLORS) ---------- */
export const WS_ICONS = ['menu_book', 'code', 'database', 'badge', 'work', 'school', 'science', 'sports_esports', 'flight_takeoff', 'music_note', 'restaurant', 'fitness_center', 'savings', 'favorite', 'travel_explore', 'psychology'];
export const WS_COLORS: WsColor[] = ['c-blue', 'c-teal', 'c-purple', 'c-orange', 'c-pink', 'c-green'];

/* ---------- page trees per workspace ----------
   0.9.2: the kept workspace starts with NO pages (host-requested) — the
   sidebar shows its empty state and the Create menu adds real ones. */
export const TREES: Record<string, TreeNode[]> = {
  dsa: [],
};

/* ---------- pages (prototype const PAGES) ----------
   0.9.2: none — the workspace starts empty. Icon rule stays: ty 'app' =
   micro-app (code icon) · everything else = editable note (file icon). */
export const PAGES: PagesMap = {};

/* ---------- persistence (0.8.1) ----------
   Hand the three live structures to the persistence layer BEFORE any
   body seeding: on the first visit it returns 'seeded' and the template
   bodies below fill in; on every later load it RESTORES the last
   snapshot (saved workspaces, trees, pages and edits) and the template
   loop must be skipped — the saved bodies win over the seed. */
if (initWorld(WORKSPACES, TREES, PAGES) === 'seeded') {
  /* ---------- seed the note bodies from the prototype's <template> blocks ----------
     No seed pages exist since 0.9.2 (empty workspace), so this loop is a
     no-op — kept because newly created pages must still start with '' and
     any future seeds plug straight back in. */
  Object.entries(PAGE_TEMPLATES).forEach(([id, html]) => {
    if (PAGES[id] && PAGES[id].ty === 'note') PAGES[id].body = html;
  });
}

/* ---------- helpers (prototype functions, typed) ----------
   "kids" entries in TREES can be plain ids — normalize them to nodes. */
export function normKid(k: string | TreeNode): TreeNode {
  return typeof k === 'string' ? { id: k } : k;
}

export function countPages(wsId: string): number {
  let n = 0;
  const walk = (nodes: TreeNode[]) => {
    nodes.forEach((t) => { n++; if (t.kids?.length) walk(t.kids.map(normKid)); });
  };
  walk(TREES[wsId] || []);
  return n;
}

export function countApps(wsId: string): number {
  let n = 0;
  const walk = (nodes: TreeNode[]) => {
    nodes.forEach((t) => {
      if (PAGES[t.id]?.ty === 'app') n++;
      if (t.kids?.length) walk(t.kids.map(normKid));
    });
  };
  walk(TREES[wsId] || []);
  return n;
}

/** Icon rule from the prototype: app pages get 'code', pdf pages get 'picture_as_pdf', notes get 'description'. */
export function pageIcon(p: PageInfo): string {
  if (p.ty === 'app') return 'code';
  if (p.ty === 'pdf') return 'picture_as_pdf';
  return 'description';
}

/** Matching color class for the same rule. */
export function pageIconCls(p: PageInfo): string {
  if (p.ty === 'app') return 'ic-code';
  if (p.ty === 'pdf') return 'ic-pdf';
  return 'ic-file';
}

/** Ids of all ancestors of a page (breadcrumb order, page itself excluded). */
export function ancestorsOf(pageId: string, tree: TreeNode[]): string[] {
  const walk = (nodes: TreeNode[], path: string[]): string[] | null => {
    for (const raw of nodes) {
      const n = normKid(raw);
      if (n.id === pageId) return path;
      if (n.kids?.length) {
        const found = walk(n.kids.map(normKid), [...path, n.id]);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(tree, []) ?? [];
}

/** Short random page id for URLs, e.g. "p-k3f9q2" (like the ids you saw in Confluence). */
export function newPageId(): string {
  return 'p-' + Math.random().toString(36).slice(2, 8);
}

/** "Dec 5, 2025" style date for new pages. */
export function todayLabel(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Insert a node under parentId (walks the tree); false if the parent vanished.
    Kids in TREES can be plain id strings — normalize them IN PLACE before
    using them, otherwise "n" would be a detached copy and the insert would
    be pushed onto an object the tree never references (silently lost). */
export function insertUnder(tree: TreeNode[], parentId: string, node: TreeNode): boolean {
  /* walks the ORIGINAL array (not a normalized copy) and normalizes each
     entry IN PLACE — string kids become real nodes the tree references */
  const walk = (nodes: (string | TreeNode)[]): boolean => {
    for (let i = 0; i < nodes.length; i++) {
      const n = normKid(nodes[i]);
      nodes[i] = n; // write back so later mutations stick
      if (n.id === parentId) {
        n.kids = n.kids ?? [];
        n.kids.push(node);
        return true;
      }
      if (n.kids?.length && walk(n.kids)) return true;
    }
    return false;
  };
  return walk(tree);
}

/** Home page groups, always in this order, empty groups dropped. */
export const HOME_GROUPS = ['Study', 'Career', 'Personal'];

/** Remove a node (by page id) from a workspace tree — prototype removeFromTree(). */
export function removeFromTree(tree: TreeNode[], id: string): boolean {
  const walk = (nodes: (string | TreeNode)[]): boolean => {
    for (let i = 0; i < nodes.length; i++) {
      const n = normKid(nodes[i]);
      if (n.id === id) {
        nodes.splice(i, 1); // splice the ORIGINAL array — the tree keeps referencing it
        return true;
      }
      if (n.kids?.length && walk(n.kids)) return true;
    }
    return false;
  };
  return walk(tree);
}

/** Does the tree node of `pageId` have children? (an empty page with
    children is a deliberate structure — never auto-discarded) */
export function hasChildren(tree: TreeNode[], pageId: string): boolean {
  const walk = (nodes: (string | TreeNode)[]): boolean =>
    nodes.some((raw) => {
      const n = normKid(raw);
      return n.id === pageId ? !!n.kids?.length : !!n.kids?.length && walk(n.kids);
    });
  return walk(tree);
}

/** Body HTML → plain text (tags stripped, entities flattened, whitespace
    collapsed). Used for the "is this page empty?" check and word counts.
    0.9.1: BlockNote exports EMPTY paragraphs as <p>￼</p> (U+FFFC object
    replacement char as a content placeholder) — those must NOT count as
    text, otherwise a page that only ever got Enter pressed would never
    be detected as empty and the "no empty pages" rule would break. */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\uFFFC\u200B-\u200D\uFEFF]/g, '') // BN empty-paragraph placeholder + zero-widths
    .replace(/&nbsp;/gi, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Reading time for the byline — prototype tplWords(): words / 200, min 1. */
export function readMinutes(bodyHtml: string): number {
  const words = htmlToText(bodyHtml).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
