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
  ty: 'note' | 'app' | 'pdf';   // note = editable page, app = micro-app page, pdf = PDF reader page
  body?: string;    // saved note body (HTML in the mock world; markdown later)
  when: string;     // created date
  recent?: string;  // shown under "Recent activity" if edited recently
  /** v0.10.0 — micro-app pages only: the embed registration (mock stand-in
      for the design doc's micro_apps registry row + page_embeds row; the
      page title doubles as the registry `name`). Notes never carry this. */
  app?: MicroAppEmbed;
  /** PDF pages only: the embedded PDF file (base64-encoded for mock storage).
      Real backend will move this to object storage (Supabase). */
  pdf?: PdfEmbed;
}

/** One source file of an in-page micro-app. Paths are relative, normalized
    virtual paths like 'index.html' or 'lib/utils.js' — never touch disk. */
export interface AppFile {
  path: string;      // e.g. 'index.html', 'styles.css', 'lib/utils.js'
  content: string;   // UTF-8 source text
}

/** Where an app page's code lives: on its own hosted origin, or as files
    stored with the page and run in an opaque-origin sandbox. */
export type AppSource = 'url' | 'files';

/** What a micro-app page knows about the app it embeds — deliberately thin,
    exactly the design doc's registry fields (§3.5 / micro_apps table):
    name comes from the page title, everything else lives here. Hosted apps
    keep their code on their own origin; file-based apps store source files
    with the page (files + entry). */
export interface MicroAppEmbed {
  source?: AppSource; // absent in 0.10.0 snapshots → derive from url/files
  url?: string;      // hosted entry URL, https:// enforced (http allowed for localhost dev)
  desc?: string;     // one-line description (registry `description`)
  host?: string;     // hosting provider: Vercel / Firebase Hosting / Cloudflare Pages / GitHub Pages / In-page / Other
  store?: string;    // storage provider: Supabase / Firebase / None — its own project, never Loomy's
  /* File-based apps (source === 'files'): source text lives with the page
     in the mock world (the real backend will move this to a files table). */
  files?: AppFile[];
  entry?: string;    // entry HTML path within files (default: index.html / first .html)
}

/** What a PDF page knows about its embedded PDF — deliberately thin.
    The PDF file is stored as a base64 string in the mock world; the real
    backend will move this to object storage (Supabase). */
export interface PdfEmbed {
  /** Base64-encoded PDF file content. */
  fileBase64: string;
  /** Original filename. */
  filename: string;
  /** File size in bytes. */
  fileSize: number;
  /** Number of pages in the PDF. */
  numPages?: number;
}

/* ============================================================
   PDF reader types (ported from open-pdf-reader)
   ============================================================ */

/** Page rotation in degrees. */
export type Rotation = 0 | 90 | 180 | 270;

/** View mode for the PDF reader. */
export type ViewMode = 'continuous' | 'single' | 'spread';

/** Fit mode for zoom. */
export type FitMode = 'custom' | 'fit-width' | 'fit-page' | 'fit-spread';

/** Annotation tool types. */
export type AnnotationTool = 'select' | 'ink' | 'highlight' | 'text' | 'eraser';

/** Normalized coordinates in the unrotated CropBox, origin at top-left. */
export interface NormalizedPoint {
  x: number;
  y: number;
}

interface AnnotationBase {
  id: string;
  pageNumber: number;
  color: string;
  /** Stroke width or font size, measured in PDF points. */
  size: number;
}

export interface InkAnnotation extends AnnotationBase {
  kind: 'ink';
  points: NormalizedPoint[];
}

export interface HighlightAnnotation extends AnnotationBase {
  kind: 'highlight';
  points: NormalizedPoint[];
}

export interface TextAnnotation extends AnnotationBase {
  kind: 'text';
  /** Top-left corner of the text block, normalized to the unrotated CropBox. */
  x: number;
  y: number;
  text: string;
}

export type Annotation = InkAnnotation | HighlightAnnotation | TextAnnotation;
export type StrokeAnnotation = InkAnnotation | HighlightAnnotation;

export interface ToolStyle {
  color: string;
  size: number;
}

export interface ToolSettings {
  ink: ToolStyle;
  highlight: ToolStyle;
  text: ToolStyle;
}

/** The in-progress text editor, kept outside annotation history until commit. */
export interface TextEditDraft {
  id: string;
  pageNumber: number;
  x: number;
  y: number;
  value: string;
  originalText: string;
  color: string;
  size: number;
  isNew: boolean;
}

/** Page dimensions are in PDF points (72/inch). `base*` describes the page
    after its CropBox is applied but before `/Rotate` or a user rotation.
    This is the PDF reader's internal page info, distinct from Loomy's PageInfo. */
export interface ReaderPageInfo {
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  intrinsicRotation: Rotation;
  viewWidth: number;
  viewHeight: number;
}

/** Notice kinds for toast notifications. */
export type NoticeKind = 'info' | 'success' | 'error';

/** Notice for toast notifications. */
export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}

/** One node of the sidebar page tree. */
export interface TreeNode {
  id: string;       // key into the pages map
  kids?: (string | TreeNode)[];  // plain id or nested node — normKid() handles both
}

export type WorkspacesMap = Record<string, Workspace>;
export type PagesMap = Record<string, PageInfo>;
