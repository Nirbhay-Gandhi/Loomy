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
  /** v0.10.0 — micro-app pages only: the embed registration (mock stand-in
      for the design doc's micro_apps registry row + page_embeds row; the
      page title doubles as the registry `name`). Notes never carry this. */
  app?: MicroAppEmbed;
}

/** What a micro-app page knows about the app it embeds — deliberately thin,
    exactly the design doc's registry fields (§3.5 / micro_apps table):
    name comes from the page title, everything else lives here. Loomy stores
    only this metadata; the app's HTML/JS lives on its own origin. */
export interface MicroAppEmbed {
  url: string;      // entry URL, https:// enforced (http allowed for localhost dev)
  desc?: string;    // one-line description (registry `description`)
  host?: string;    // hosting provider: Vercel / Firebase Hosting / Cloudflare Pages / GitHub Pages / Other
  store?: string;   // storage provider: Supabase / Firebase / None — its own project, never Loomy's
}

/** One node of the sidebar page tree. */
export interface TreeNode {
  id: string;       // key into the pages map
  kids?: (string | TreeNode)[];  // plain id or nested node — normKid() handles both
}

export type WorkspacesMap = Record<string, Workspace>;
export type PagesMap = Record<string, PageInfo>;
