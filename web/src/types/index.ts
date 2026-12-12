/* ============================================================
   types — the shapes of our data, shared everywhere.
   Naming follows the prototype (n = name, ic = icon, c = color…)
   so it is easy to compare against GLM_v4.html.
   ============================================================ */

/** Background color classes for workspace chips (defined in shared.css). */
export type WsColor = 'c-blue' | 'c-teal' | 'c-purple' | 'c-orange' | 'c-pink' | 'c-green';

/** One workspace (like a Confluence "space"). */
export interface Workspace {
  id: string;
  n: string;        // name
  ic: string;       // Material Symbols icon name, e.g. 'code'
  c: WsColor;       // chip color class
  grp: string;      // home page group: Study / Career / Personal
  upd: string;      // "updated" label on the card
  when: string;     // creation date shown on the welcome page
  desc: string;     // card description
  wel: string;      // welcome paragraph (may contain <b> tags)
}

/** A single page inside a workspace. */
export interface PageInfo {
  t: string;        // title
  ws: string;       // workspace id it belongs to
  ty: 'note' | 'app';   // note = editable page, app = micro-app page
  body?: string;    // saved note body (HTML in the mock world; markdown later)
  when: string;     // created date
  recent?: string;  // shown under "Recent activity" if edited recently
}

/** One node of the sidebar page tree. */
export interface TreeNode {
  id: string;       // key into the pages map
  kids?: (string | TreeNode)[];  // plain id or nested node — normKid() handles both
}

export type WorkspacesMap = Record<string, Workspace>;
export type PagesMap = Record<string, PageInfo>;
