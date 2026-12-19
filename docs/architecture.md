# Loomy Architecture

## 1. Overview

Loomy is a **frontend-only** Confluence/Notion-style web app. Its differentiating idea is **embedding custom mini apps in pages**: a user builds a standalone app in HTML/CSS/JS, optionally backed by Firebase or Supabase, and plugs it into a page. Two source kinds exist: a **hosted URL** (the app lives on its own origin) or **in-page files** (HTML/CSS/JS/JSON/SVG files stored with the page and compiled at runtime into an opaque-origin sandboxed iframe). The core note-taking part exists; the micro-app runtime now supports both sources. Workspaces also support an optional **subspace** layer: pages without an explicit assignment implicitly live in **General**, while user-created subspaces provide separate filtered homes and page trees without changing the single-workspace default.

- **Stack**: React 19 + TypeScript strict + Vite, TanStack Query (data cache), Zustand (UI state), react-router-dom (client routing).
- **Editor**: BlockNote 0.57 (ProseMRIR-based, MIT) — copied verbatim from a standalone POC in `src/loomy-editor/`, restyled to match the Confluence prototype (`GLM_v4.html`).
- **Backend**: none yet. All data lives in an in-memory mock API (`src/lib/mockApi.ts` over `src/lib/mockData.ts`), persisted to `localStorage` via `src/lib/persist.ts`. The mock backend was deliberately left untouched during the 2026-12-17 cleanup and remains the only data layer until a real backend exists.
- **Releases tracked**: web `package.json` is at **v0.10.0**; `web/README.md` documents iterations up to 0.9.2; the `docs/project-highlevel-style-theme.md` file describes planned module-01 (theme/tokens/icon-font) work at v0.45.1 — those changes have **not** been applied to the current source.
- **Cleanup (2026-12-17)**: 32 files unreachable from `src/main.tsx` were removed (the broken Tailwind/lucide-react parallel layer, legacy editor/embed modules and unused editor side-menu variants). A verbatim backup + manifest is in `backup/removed-dead-code-2026-12-17/`. `npx tsc --noEmit` and `npm run build` now pass cleanly.

## 2. Project structure (source only, node_modules excluded)

```
web/
├── index.html                      # entry HTML (Google Fonts preconnects; #root mount point)
├── vite.config.ts                  # Vite: react plugin, __APP_VERSION__ define, /__loomy_version endpoint,
│                                   # Cache-Control: no-store, strictPort: true
├── tsconfig.json                   # strict, noUnusedLocals/Parameters, verbatimModuleSyntax, isolatedModules
├── package.json                    # v0.10.0; deps: react, react-dom, react-router-dom, zustand,
│                                   # @tanstack/react-query, @blocknote/* (core/react/mantine/code-block;
│                                   # the code-block package pulls Shiki for syntax highlighting)
├── src/
│   ├── main.tsx                    # React root, QueryClientProvider, global stylesheets,
│                                   # fresh-bundle guard (guardAgainstStaleBundle)
│   ├── App.tsx                     # shell + URL routes (/workspaces, /w/:wsId, /w/:wsId/s/:subspaceId, /w/:wsId/:pageId)
│   ├── vite-env.d.ts               # declares __APP_VERSION__
│   ├── types/index.ts              # shared TS types (Workspace, PageInfo, TreeNode, MicroAppEmbed…)
│   ├── styles/*.css                # tokens, shared, topbar, sidebar, workspace, modal,
│   │                               # appfiles (App files modal + file-app runtime bars), subspaces, home
│   ├── lib/
│   │   ├── mockData.ts             # WORKSPACES / TREES / PAGES seed data + helpers + htmlToText
│   │   ├── mockApi.ts              # fake backend (create/read/update/delete pages, workspaces, apps)
│   │   ├── persist.ts              # localStorage snapshot of the mock world (loomy-demo-v1)
│   │   ├── pageTemplates.ts        # static seeded page bodies (prototype <template> HTML)
│   │   ├── queryClient.ts          # single TanStack QueryClient instance
│   │   ├── toast.ts                # window 'loomy:toast' custom-event pub/sub
│   │   ├── appFiles.ts             # file-app virtual FS: extensions, limits, path/entry rules, starter files
│   │   ├── appFilesApi.ts          # additive mock endpoints for file apps (createFileAppPage,
│   │   │                           # saveAppFiles, saveAppSettingsWithFiles)
│   │   ├── appStorage.ts           # per-app storage bridge: load/apply/clear under loomy-appdata-v1:<pageId>
│   │   ├── codeHighlight.ts        # cached Shiki highlighter for published code (view DOM only)
│   │   ├── pageFonts.ts            # six per-page font choices + loomy-page-font-v1 persistence
│   │   ├── subspaces.ts            # additive General/subspace registry, membership, filtered trees
│   │   └── microAppRuntime.ts      # compileMicroApp: inline CSS/JS, module import map, CSP, fetch/storage/error shims
│   ├── loomy-editor/               # BlockNote editor POC (verbatim copy), restyled for Loomy
│   │   ├── index.ts, LoomyEditor.tsx, schema.ts, icons.ts
│   │   ├── Toolbar.tsx, DragHandleMenu.tsx, SearchControl.tsx
│   │   ├── IconPicker.tsx, DebugDrawer.tsx
│   │   ├── blocks/{callout,collapsible,tabs,divider,icon}.tsx, blocks/languages.ts
│   │   └── loomy-editor.css        # all editor styles, scoped under .loomy-editor
│   ├── features/
│   │   ├── subspaces/              # SubspacesHome, SubspaceModals, UI store + page-creation flow
│   │   ├── pages/                  # PageView (view + edit), queries, AppView (hosted iframe /
│   │   │                           # in-page file sandbox), NewAppForm, AppFilesModal, appFormStore
│   │   ├── workspaces/             # WorkspaceView, WorkspacesHome, WelcomePage, WorkspaceMenu,
│   │   │                           # WorkspaceCard, NewWorkspaceForm, newWsStore, queries
│   │   └── tabs/                   # TabStrip, store, splitStore (two-pane split editor)
│   └── components/
│       ├── layout/{Topbar,Sidebar,CreateMenu}.tsx
│       └── ui/Toasts.tsx
```

## 3. Data model (types/index.ts)

The model follows the prototype's short-field naming (`n`=name, `ic`=icon, `c`=color, `ty`=type).

- **Workspace** `{ id, n, ic, c (WsColor), grp ('Study'|'Career'|'Personal'), upd, when, desc, wel }`
- **PageInfo** `{ t (title), ws (workspace id), ty ('note'|'app'), body (HTML), when, recent?, app? (MicroAppEmbed) }`
- **AppFile** `{ path, content }` — virtual relative path + UTF-8 text; **AppSource** `'url' | 'files'`
- **MicroAppEmbed** `{ source?, url?, desc?, host?, store? ('Supabase'|'Firebase'|'None'), files?, entry? }` — `url` is required for hosted apps, `files`/`entry` for in-page file apps. Old 0.10.0 snapshots without `source` are normalized by `appSource()` (files with no url → `'files'`, otherwise `'url'`).
- **TreeNode** `{ id, kids?: (string | TreeNode)[] }` — plain-string kids are normalized to nodes in place (`normKid`, `insertUnder`)

Type note: `types/index.ts` is the single source of shared types and compiles cleanly. The removed parallel layer's extra types (`User`, `Page`, `PageContent`, `PageInput`, `PagePatch`, `WorkspaceInput`, `MicroApp`, `PageType`) no longer exist in the codebase.

## 4. Routing and shell

`App.tsx` holds `BrowserRouter` + `<Routes>`:

| URL | Screen |
|-----|--------|
| `/` | redirects (replace) to `/workspaces` |
| `/workspaces` | workspace home (card grid) |
| `/w/:wsId` | workspace welcome page (no active page) |
| `/w/:wsId/:pageId` | workspace with the named page open as active tab |
| `*` | redirects to `/workspaces` |

The `Topbar` renders above `<Routes>` and reads `wsId`/`pageId` via `useMatch('/w/:wsId/:pageId?')`. Views swap with `.view.on` display toggling. The tab list is session state (Zustand `tabs` store) — the URL only records the active page; a deep link opens that page as a new tab.

`WorkspaceView` reconciles the URL against data once workspaces load:
- unknown workspace → `/workspaces`
- unknown page → `/w/:wsId`
- page in another workspace → URL moves to the page's real workspace
All redirects use `navigate(..., { replace: true })` plus a toast, so the URL always matches the screen.

While data loads (cold deep-link), `WorkspaceView` shows an explicit "Loading workspace…" boot state instead of a blank screen.

## 5. The "no empty pages" rule (user rule, kept forever)

A page is **empty** when its title is blank/Untitled AND its body has no text (app pages: a registered entry URL counts as content; file-based apps also never count as empty while they have `source === 'files'` or stored files — `discardPageIfEmpty` in `features/pages/queries.ts` guards them before calling `mockApi.pageIsEmpty`, which was kept untouched; unregistered apps fall back to the title check). A page with children is never empty.

Empty pages are discarded (deleted from `PAGES` and the tree, tab dropped, toast shown) when:
- the URL moves off them (`WorkspaceView` unmount/prev-pageId effects)
- Publish or Cancel with nothing typed (`PageView.onPublish` / `onCancelEdit`)
- `discardPageIfEmpty()` in `features/pages/queries.ts` (shared imperative helper)

## 6. Data flow

```
mockData.ts (WORKSPACES/TREES/PAGES seed)
   → initWorld() in persist.ts
      → first visit: seed template bodies, save snapshot to localStorage (loomy-demo-v1, WORLD_VERSION=3)
      → later loads: RESTORE snapshot in place (same object references)
mockApi.ts (fake HTTP with delay; writes synchronous, delay only fakes latency)
   → queries.ts hooks (TanStack Query useQuery/useMutation)
   → components render
```

Every `mockApi` mutation calls `scheduleSave()` (600 ms debounce) plus `pagehide`/`visibilitychange` safety nets. `resetDemoWorld()` detaches the world, wipes `localStorage`, and reloads (avatar menu → "Reset demo data").

`queryClient.ts` exports a single `QueryClient` used by `main.tsx` and imported imperatively by `features/pages/queries.ts` (`discardPageIfEmpty`) to invalidate queries after mutations.

## 7. The page editor (BlockNote POC) — `src/loomy-editor/`

Integrated in v0.9.0, copied verbatim from a standalone POC. `PageView` renders `<LoomyEditor initialHtml={p.body} onChange={...} onPublish={...} onCancel={...} pageHeader={...} />`. The optional additive `pageHeader` slot places the editable title AFTER the sticky formatting toolbar and BEFORE the document (Confluence order); BlockNote-only keyboard handlers explicitly ignore events from that host header. A page's first edit session starts with a genuinely empty title and a CSS **Page Title** placeholder that disappears on focus (never saved as text); existing pages keep their title, and no contenteditable title has a blue focus underline. Edit-header top padding is reduced to 8px.

Key integration points:
- Seed: `editor.tryParseHTMLToBlocks(initialHtml)` then `editor.replaceBlocks(...)` — runs once on mount.
- Every change exports HTML via `editor.blocksToHTMLLossy(editor.document)` (debounced 300 ms since v0.9.3) → `onEditorChange` → `savePageBody` (autosave per keystroke) + marks the tab dirty.
- Publish flushes any pending emit, then calls `onPublish` (exits edit mode). The editor keeps its own save chip ("All changes saved" / "Saving…").
- `onPublish`/`onCancel` are optional additive props (v0.9.0/v0.9.1); when absent the POC's demo "Published" toast runs.

### Schema (`schema.ts`)
Extends `BlockNoteSchema.create()`:
- `codeBlock` re-registered via `createCodeBlockSpec({ supportedLanguages: LOOMY_LANGUAGES })` — native language `<select>` in the block header (~35 languages, `blocks/languages.ts`).
- Custom blocks: `loomyCallout`, `loomyCollapsible`, `loomyTabs`, `loomyTabPane`, `divider` (replaces built-in).
- Inline content: `le-icon` (Material Symbols SVG data URLs).

### Custom blocks
- **callout** (`callout.tsx`): 5 variants (info/warn/ok/tip/error), icon cycles type, exports `<div class="callout callout-X" data-callout-type="X">`.
- **collapsible** (`collapsible.tsx`): layout block, measured-height WAAPI animation (320 ms), exports `<div data-le-collapsible data-collapsed data-summary>`.
- **tabs** (`tabs.tsx`): `loomyTabs` layout block allows `loomyTabPane` children (`placeable: "namedOnly"`), active pane via pure CSS `data-active` nth-child rules, exports `<div data-le-tabs data-active-tab>`.
- **divider** (`divider.tsx`): replaces built-in divider, exports `<hr>`.
- **icon** (`icon.tsx`): inline content, exports `<img class="le-icon" data-icon="name" src="data:...">`.
- **codeBlock** (native BlockNote spec re-registered in `schema.ts` via `createCodeBlockSpec({ defaultLanguage: "text", supportedLanguages: LOOMY_LANGUAGES })`): working header language `<select>`, Shiki token colors in edit mode, exports `<pre><code data-language>`. Published code is highlighted in the view DOM by `lib/codeHighlight.ts` (cached Shiki highlighter, dynamically loaded grammars/themes; saved HTML stays plain). Copy reports the actual Clipboard API/execCommand outcome, shows Copied/check feedback or an error toast, and copies the exact code text.

### Toolbar (`Toolbar.tsx`)
Fixed top toolbar (sticky), horizontally scrollable row with edge-fade + chevron affordance. Panels render at wrapper level (never clipped by `overflow-x`). Controls: page font (six choices), block type (Paragraph/Quote/H1-H3), B/I/U/S, text+background color (9 core colors each), lists, indent/outdent, alignment, table/image/link, ⋯ more (strikethrough/inline code/caption/clear/callout/collapsible/divider/codeblock/icon), **+v** (`add` + downward `expand_more` icons), undo/redo, search, autosave chip, Cancel (optional), Publish. +v contains **Markdown Mode** and an **Export** sub-list — **Export as HTML** / **Export as JSON** open the existing right-side drawer. One shared floating hover label is positioned from the hovered button's rect; format highlights are driven by `selectionchange` → `queryCommandState`/`queryCommandValue`.

### Page fonts (`lib/pageFonts.ts`)
The toolbar's page-font dropdown offers Inter, Arial, Georgia, Times New Roman, Verdana and Trebuchet MS. The choice is stored per page under `localStorage` key `loomy-page-font-v1:<pageId>` and drives `--page-font` in both `PageView` and `LoomyEditor`: title, rich content, Markdown source and published body all change, while editor chrome stays on `--ui`. Code blocks and inline code always use Consolas (`--mono`).

### Markdown Mode (additional authoring path)
+v → **Markdown Mode** swaps only `.le-content` for a plain-text Markdown textarea using the page font; the title, Publish/Cancel, autosave chip and +v menu remain. Entering flushes pending rich edits and exports the current document with `blocksToMarkdownLossy`; edits are debounced 300ms, parsed with `tryParseMarkdownToBlocks`, synchronized into the hidden BlockNote document, and saved through the SAME `blocksToHTMLLossy` → `PageView.decorateBody` path. Publish flushes the latest conversion before rendering; Cancel drops pending Markdown work. Fence aliases are normalized to `LOOMY_LANGUAGES` ids on entry/conversion (`js` → `javascript`, unknown → `text`) so returning to rich mode cannot crash the syntax highlighter. The menu item uses `edit_note`; the active-mode label is text-only. The Markdown textarea uses `var(--page-font)` (Inter 14.5px by default), not a fixed monospace font. Rich heading wrappers and their h1/h2/h3 children explicitly reset inline margin/padding/text-indent so `##` and `###` stay flush-left like `#`. The chosen mode is a per-page browser UI preference under `localStorage` key `loomy-editor-mode-v1:<pageId>` (`markdown`/`rich`), so a Markdown-authored page reopens directly in Markdown Mode after Publish/reload with its source rehydrated from the saved HTML; switching back to rich is remembered too. Normal rich-editor Markdown input rules and paste behavior are untouched.

### Drag-handle menu (`DragHandleMenu.tsx`, v0.9.3)
The separate "+" button was removed; the drag handle is the only gutter element. Its dropdown: Delete, Colors (BlockNote's `BlockColorsItem`), Toggle header row/column (tables), Add block above/below. The insert rows use the same plain-text `bn-menu-item` markup as the stock items. The hovered block is found geometrically (block whose rect vertically contains the drag button's centre, smallest horizontal gap).

## 8. View-mode rendering — `PageView.decorateBody()`

Saved BlockNote external HTML is rendered via `dangerouslySetInnerHTML` after DOM-based decoration (`DOMParser`, v0.9.1 replaced regexes):

- `<p>￼</p>` (BN empty-paragraph placeholder) → real empty line (`<br>`); stray placeholders stripped.
- `<pre data-language>` → `.codeblk` shell (language label + Copy button).
- `li > details` + toggle headings → collapsed by default, children wrapped in `.tgl-body` clipper, summary click animates height 320 ms (WAAPI).
- `[data-le-collapsible]` → real `<details class="le-collapsible-view">` honoring `data-collapsed`.
- `[data-le-tabs]` → real tabs (header buttons + panes, delegated click switches `data-active`).
- `table` (non-`.dtable`) → `.le-tbl-scroll` clipper; colgroup widths honored; missing colgroup gets 120px/column floor; user-resized tables get `.le-tbl-fixed` (table-layout: fixed).
- Legacy prototype template bodies (`.dtable`, existing `.codeblk` shells) are left untouched.
- Every h1/h2/h3 (including toggle-heading summaries) gets a stable `data-heading-id`/id from a text slug plus occurrence suffix and a hover/focus `.heading-anchor` linking to `/w/:wsId/:pageId#<slug>`. The anchor exists only in the decorated view DOM, never in saved HTML. Plain clicks COPY the absolute section URL to the clipboard (check icon + success toast, or an explicit failure toast) without navigating or opening a tab; the `href` remains a shareable deep link for native/integrated-app use. Hash navigation expands collapsed toggle/collapsible ancestors, scrolls to the heading, and briefly highlights it. Body page links still open through the Loomy tab model.

Delegated `onBodyClick` handles: animated disclosure toggles, copy-code buttons, tab switching, checklist rows, legacy `[data-task]` tasks, and `[data-page]` link chips/page cards (navigate).

Micro-app pages (`ty === 'app'`) skip BlockNote entirely and render via `AppView` (hosted sandboxed iframe or opaque-origin file sandbox, see below).

**Page chrome (all page types)**: breadcrumb bars (including their workspace avatar) and the headline's bottom rule are gone. Note headlines show the title plus only **Edit** and the shared **⋯ page-actions menu** (`PageActionsMenu.tsx`); creation/read metadata, Save for later, Watch, Share, and export/move/restrictions live in that menu. The old empty-page “Start writing…” hint is permanently removed. In edit mode the sticky formatting toolbar precedes the title. App pages do not render this note headline at all — see §9.

## 9. Micro-app embedding (0.10.0 — hosted URL + in-page files)

Two source kinds share one registration panel (`NewAppForm`, `appFormStore`, `queries.ts`):

- **Hosted URL** (`source: 'url'`, original 0.10.0 path): thin registry per design doc §3.5 — name (= page title), entry URL, description, hosting provider (Vercel/Firebase Hosting/Cloudflare Pages/GitHub Pages/Other), storage provider (Supabase/Firebase/None). The app lives on its own origin with its own storage; Loomy stores metadata in `PageInfo.app`.
- **In-page files** (`source: 'files'`): HTML/CSS/JS/JSON/SVG/etc. text files live with the page in `MicroAppEmbed.files` (max 32 files, 150k chars/file, 800k chars total, 120-char paths; extensions: html, htm, css, js, mjs, json, svg, txt, md, xml, webmanifest, csv). `entry` names the HTML entry (defaults to `index.html`, else first HTML/HTM file via `resolveEntry` in `lib/appFiles.ts`). No hosting required.

The `NewAppForm` modal has a Hosted URL / In-page files segmented toggle (`queries.ts` `useCreateAppPage`: hosted validates `urlCheck`; files calls `createFileAppPage` with starter `index.html`/`styles.css`/`app.js`, then auto-opens `AppFilesModal`). Edit mode pre-selects the app's source and loads its files. `useSaveAppSettings` only calls the untouched `mockApi.saveAppSettings` for pure hosted apps; file-aware saves go through `lib/appFilesApi.ts` (`saveAppFiles`, `saveAppSettingsWithFiles`) so files/entry survive source or title edits, then re-render/invalidate via `useSaveAppFiles`.

**Entry-URL rules** (`urlCheck` in `NewAppForm.tsx`, mirroring §4.5): `https://` only; never Loomy's own origin (escape hatch — hard no); `http://localhost`/`127.0.0.1`/`[::1]` tolerated for dev with a warn hint. (Hosted apps only.)

**Generation prompt** (`generationPrompt` in `NewAppForm.tsx`, Appendix B): fixed prompt instructing an LLM to emit a single self-contained `index.html`, no external deps except the named storage SDK, hard security rules (no eval/Function, no window.top/parent/postMessage, no requests to Loomy's domains), storage scoped to the user's own id.

**Hosted rendering** (`HostedAppView` in `AppView.tsx`, design doc §4.5 contract, unchanged):
```html
<iframe sandbox="allow-scripts allow-forms allow-popups allow-modals allow-same-origin"
        referrerPolicy="no-referrer" allow="clipboard-write"
        width="100%" height="100%" border="0" src={entryUrl}>
```
The iframe is on its own origin, no Loomy credentials cross in; `allow-same-origin` is safe only because hosted apps must live on a separate origin. Registered pages show the shared app page header (page title, Edit settings, Reload via a keyed iframe remount, ⋯ menu) + iframe + loading veil (lifts on `onLoad`; 12 s → "still loading" hint since cross-origin frames can't report errors). Open app and Fill page live in the menu. Unregistered pages keep the same header above an empty state with "Add app files" (opens the editor) and "Register a hosted app" (opens settings).

**In-page file runtime** (`microAppRuntime.ts` `compileMicroApp` + `FileAppView`):
- Compiles the entry HTML and its local CSS/JS into one HTML document: local `<link rel="stylesheet">` becomes inline `<style>`; classic and `type="module"` `<script src>` are inlined; missing local references produce warnings in a dismissible bar instead of failing. ES module imports are rewritten to bare virtual specifiers (`@loomy-app/<path>`) mapped by an injected `<script type="importmap">` to `data:text/javascript;base64,...` URLs; CSS `url(...)` and local image refs become data URLs.
- CSP meta: `default-src 'none'`; scripts/styles allow inline plus `https:`/localhost dev origins; assets `data:`/`blob:`/`https:`; `connect-src` allows `https:`, `wss:` and localhost/127.0.0.1 http/ws; `frame-src 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`; no `'unsafe-eval'`.
- Served from a Blob URL (revoked on cleanup) in an iframe with the **opaque-origin sandbox**: `sandbox="allow-scripts allow-forms allow-modals allow-popups"` (NO `allow-same-origin`), `referrerPolicy="no-referrer"`, `allow="clipboard-write"`, `credentialless` (set via ref). Scripts cannot touch Loomy's DOM, cookies, LocalStorage or globals; `window.origin === 'null'`.
- Injected bootstrap shims `localStorage` (persisted through the parent bridge), `sessionStorage` (in-memory only), a virtual `fetch()` for relative app files (served from `files` as data URLs), and `error`/`unhandledrejection` reporting. It posts `{ source: 'loomy-app', appId, type: 'storage' | 'runtime-error', ... }` to the parent.
- `FileAppView` validates `event.source === iframe.contentWindow`, the `loomy-app` marker, and `appId === pageId`; storage ops (`set`/`remove`/`clear`, validated against key/value/total limits) are applied by `lib/appStorage.ts` under `localStorage` key `loomy-appdata-v1:<pageId>` (mock DB untouched). Runtime errors show in a dismissible `.app-err` bar; compile errors show a "Could not start this app" panel. The app page header shows the page title, Edit settings and Reload (recompiles, reading fresh storage); App files, **Open in tab**, **Fill page**, Clear data and standard page actions live in its ⋯ menu, with source/entry/storage metadata. Empty states keep that header and offer "Add/Open App files" + "App settings" in the body.
- **Open in tab** (escape hatch for APIs iframes block, e.g. File System Access `showOpenFilePicker`): `FileAppView` recompiles with `standalone: true` and `window.open`s the Blob URL as a TOP-LEVEL document (opener severed, Blob URL kept alive while the tab is open via `win.closed` polling so refresh works, revoked shortly after it closes; popup-blocked → toast). The compiled bootstrap runs without a parent bridge: the storage shim persists straight into the browser's localStorage under the same `loomy-appdata-v1:<pageId>` key, enforcing the same limits via the shared `APP_STORAGE_LIMITS` export of `appStorage.ts`, and runtime errors render in a small in-document overlay bar instead of the parent `.app-err` bar. Trust trade-off is explicit in the tooltip: unlike the opaque-origin iframe, a standalone tab is same-origin with Loomy (not sandboxed) — only open apps you trust.

**App files editor** (`AppFilesModal.tsx`, opened via `appFormStore.openAppFiles`): wide two-pane modal — left file list (New with validated path, Rename, Delete, Set entry, Import via file picker; unsupported/binary files rejected per-file), right monospace textarea editor (kind badge, entry chip, Save & run / Cancel); usage meters; dirty-state guard on Cancel/Escape/backdrop; Ctrl/Cmd+S saves. Delete removes the file from the draft immediately (no confirmation — the saved app is untouched until Save & run, and Cancel/Escape still discards via the dirty guard). New files get starter content from `defaultFileContent`; same-path imports overwrite; deleting the entry falls back to `resolveEntry` (pick next HTML). `validateAppFiles` runs before save, and at least one HTML file is required.

**Page chrome** (`PageView.tsx` + `AppView.tsx`): app pages render only `<div class="doc app-doc">` and the embed — no note headline or breadcrumbs. `AppPageHeader` is the actual page header for hosted, file, empty and error states: app title, Edit (settings), Reload and ⋯. Everything else (App files, Open app/Open in tab, Fill page, Clear data, favorite/watch/share/page actions) is in the menu. `WelcomePage` app cards still show "In-page sandbox app" for file apps, and app pages never enter BlockNote edit mode. **Fill page** keeps its previous behavior: `.doc.app-doc.app-fill` drops the doc's bottom padding and the embed's min-height/bottom radius so the app stretches flush to the bottom of the page area; the choice persists under `localStorage` key `loomy-appfill-v1:<pageId>` (not mock data).

**Not yet built**: the design doc's `micro_apps` registry + `page_embeds` tables (currently collapsed into `PageInfo.app`), server-side persistence/real backend, and app-to-Loomy contracts beyond the storage/error bridge. Binary assets are not supported inside file apps (text formats only).

## 10. Workspaces

- **WorkspacesHome** (`/workspaces`): hero + search (Ctrl+K stub → toast "Full-text search — next iteration") + cards grouped by Study/Career/Personal (`HOME_GROUPS`), last group gets a dashed "New workspace" card. Page/app count chips were removed.
- **WorkspaceCard**: icon chip (`ws-ico`), name, desc, updated time, star/more mini-buttons (toasts); page/app counts were removed here, from the sidebar/workspace header, welcome metadata and switcher rows too.
- **WelcomePage** (workspace root, no pageId): welcome panel (`ws.wel` HTML), "Pages" cards (top-level tree nodes, `pageIcon`/`pageIconCls`: file=note, code=app), "Recent activity" list. The workspace sidebar's quick nav is Home only (the Analytics stub was removed).
- **WorkspaceMenu** (switcher, used by Topbar and Sidebar): all-workspaces home, per-workspace rows with checkmark on current, "New workspace".
- **NewWorkspaceForm** (`newWsStore`): name, group (Study/Career/Personal segmented), icon (`WS_ICONS`), color (`WS_COLORS`), description. Rendered once in `App`, opened from anywhere via zustand.
- **Subspaces** (`lib/subspaces.ts`, `features/subspaces/*`): an optional layer below a parent workspace. Unmapped/existing pages implicitly belong to **General**; explicit subspaces and assignments persist separately under `localStorage` key `loomy-subspaces-v1:<wsId>` (protected mock files unchanged). Before the first explicit subspace, Home is the existing single-workspace UI. Creating one returns to parent Home with General + explicit tickets and a notice that previous pages are in General; parent Home then hides the sidebar and Pages/Recent Activity. `/w/:wsId/s/:subspaceId` opens the filtered current home (sidebar, Pages, Recent Activity); opening a page filters the sidebar to its assigned subspace. Page/app/PDF creation is automatic: a child inherits its parent page's subspace, while top-level creation uses the subspace in the current route (General otherwise), with no destination picker. Filtered trees promote children rather than showing a foreign-subspace parent. Subspace cards and the creation form reuse the workspace structures: `WorkspaceCard`, `home-in`/groups/search/new-card, and the New workspace name/group/icon/color/description fields (title New subspace + small `in <workspace>` context). The topbar Create button is Create Workspace on `/workspaces` and Create subspace inside any workspace; the old welcome-header New subspace button was removed. Once explicit subspaces exist, tab-hover breadcrumbs become **parent workspace → assigned subspace (General included) → page ancestors → current page**; before that, the original single-workspace path is unchanged. The sidebar `ws-head` shows the current subspace with `in <parent workspace>`, and its switcher (`SubspaceMenu`) starts with **All Subspaces** (`in <parent workspace>`) linking back to parent Home, followed by General and every explicit subspace.

## 11. Tabs

`features/tabs/store.ts` is the only tab store (Zustand):

`Tab { id, ws, dirty, editing, saved, editSnap? }`. Actions: `pruneTo(wsId)` (tabs are per-workspace), `ensureOpen(id, ws, flags)`, `closeOne(id)` (right → left → null fallback), `removeTab(id)`, `reorderTabs(fromIndex, toIndex)`, `setActive`, `setEditSnap`, `setEditing`, `setDirty`, `setSaved`.

`TabStrip` renders the VS Code-style bar (34px): active tab from URL, dirty dot, middle-click close, `+` creates under the open page (or top level). Closing the active tab prefers a remaining tab in the same subspace; when that subspace has no tabs left, it opens that subspace's home even if other subspace tabs remain (the original parent-home fallback remains when no explicit subspaces exist). Breadcrumbs are replaced by a portalled workspace → assigned subspace (after the first explicit subspace) → ancestors → page path popover shown only after hovering a tab for two seconds. It stays open while hovered (220ms hand-off grace) and has a **Copy URL** button using the async Clipboard API with an execCommand fallback, copied/check feedback and a toast. **Split editor** (`features/tabs/splitStore.ts` + `WorkspaceView`): a session-only VS Code-style two-pane layout. The URL/main page stays left; `splitStore.pageId` is the right page. The tab-strip split button picks the first other tab, while each tab's `split_screen` action opens/replaces that page on the right (at most two pages, never a duplicate). The right pane reuses `PageView` (rich/Markdown/apps all work) with its own title/close bar and filtered tree. Closing the right pane/tab or the main page, selecting the right page on the left (swaps the previous main right), home navigation, deletion, and workspace/subspace changes all close or reconcile the split safely. The old duplicate tab API (`uiStore` + `PageTabBar`/`useTabs`) was removed in the 2026-12-17 cleanup.

### 11.1 Tab Reordering (Drag-and-Drop)

Tabs can be reordered by dragging them horizontally within the tab strip:
- **Native HTML5 Drag-and-Drop API** — each tab has `draggable=true` and handles `onDragStart`, `onDragOver`, `onDragLeave`, `onDrop`, `onDragEnd`
- **Visual feedback** — dragged tab shows reduced opacity (`.dragging` class), drop target highlights with blue borders (`.drag-over` class)
- **State management** — `reorderTabs(fromIndex, toIndex)` action in the Zustand store moves the tab in the array; the URL remains unchanged (only the active tab is URL-driven)
- **Keyboard accessible** — middle-click still closes tabs; drag operations are mouse-only

### 11.2 Sidebar → Tab Strip Drag-and-Drop

Pages can be opened by dragging them from the sidebar page tree directly onto the tab strip:
- **Sidebar tree rows** (`Sidebar.tsx` `TreeRow`) are draggable (`draggable=true`) and emit a custom MIME type `application/x-loomy-page` containing JSON with `{ pageId, wsId, title, icon, iconCls }`
- **Tab strip drop zone** (`.tabs-scroll` in `TabStrip.tsx`) listens for `onDragOver`, `onDragLeave`, `onDrop` with `dropEffect='copy'`
- **Cross-workspace protection** — drops from a different workspace are rejected with a toast error
- **Behavior** — on drop, `ensureOpen(pageId, wsId)` is called to create the tab if needed, then navigation occurs to `/w/:wsId/:pageId` making it the active tab
- **Visual feedback** — the tab scroll area shows a dashed blue border (`.sidebar-drag-over` class) when a valid sidebar page is dragged over it

## 12. Codebase health / dead-code cleanup (2026-12-17)

A static import graph from `src/main.tsx` found 32 source files never reachable at runtime; all 44 `tsc --noEmit` errors lived in that dead set. They were moved verbatim to `backup/removed-dead-code-2026-12-17/` (see `MANIFEST.md` there for the full list and restore steps):

- **Parallel UI layer** (Tailwind + `lucide-react`, never mounted): `components/ui/{Button,Dropdown,EmptyState,Modal}.tsx`, `components/layout/{GlobalSearch,TreeFilterPanel}.tsx`, `layout/treeFilter.ts`, `features/auth/*`, `features/pages/{CreateMenu,PageTree,TreeItem,tree}`, `features/tabs/{PageTabBar,useTabs}`, `features/search/CommandPalette.tsx`, `features/workspaces/{WorkspaceForm,WorkspaceGrid}.tsx`, `stores/uiStore.ts`, `styles/index.css` (Tailwind entry). `lucide-react` is no longer referenced.
- **Legacy editor/embed modules**: `features/editor/{NoteEditor,queries,useAutosave}`, `features/embed/{EmbedView,queries}`, `features/pages/EditorBar.tsx`.
- **Unused parallel API layer**: `lib/api.ts`, `lib/mock/db.ts` (design-doc REST wrappers over a fixture DB with different field names; never imported).
- **Unused editor variants**: `loomy-editor/{ColorPicker,LoomyAddButton,SideMenu}.tsx`, `loomy-editor/blocks/codeblock.tsx` (superseded by BlockNote's built-in color item, default side menu and `createCodeBlockSpec`).

The active mock backend (`lib/mockData.ts`, `lib/mockApi.ts`, `lib/persist.ts`, `lib/queryClient.ts`, `lib/toast.ts`, `lib/pageTemplates.ts`) was **not modified**. `vite-env.d.ts` stays as an ambient declaration even though it is not imported. Result: `npx tsc --noEmit` reports 0 errors and `npm run build` succeeds; runtime behavior is unchanged (smoke-tested `/workspaces` → `/w/dsa` with no console errors).

## 13. Styling system

`tokens.css` is the single source of truth: `--bg`, `--text`, `--link` (Confluence blue `#0052cc`), `--btn`, callout/status colors, radii (`--r-s/m/l`), shadows, `--ui` font stack (Inter/system-ui), `--mono`. Base rules on `body`, `#root { flex:1; min-height:0; column }`, `.msr` Material Symbols Rounded ligature class, `.kbd` chip, scrollbars.

Component stylesheets: `shared.css` (chips, buttons, icon buttons, avatar, workspace chip colors `.c-blue/teal/purple/orange/pink/green`, CSS tooltips via `data-tip`, toasts), `topbar.css`, `sidebar.css` (resize grip 56–280px, icon rail below 72px, double-click reset), `workspace.css` (compact doc headline without a bottom rule, shared `.page-menu`/`.pm-*` page-actions dropdown, tab strip + delayed `.mt-path-tip`, VS Code `.editor-split`/`.editor-pane`/`.split-pane-bar`, body typography, callouts, tables, codeblk, status chips, link chips, view-mode decorateBody output: callouts/checklists/tables/toggles/collapsibles/tabs, micro-app `.app-embed` and its `.app-page-head`), `modal.css` (veil/modal/form fields + new-app modal additions), `appfiles.css` (imported after `modal.css` in `main.tsx`: App files modal `.af-*`, wide `.ae-chip`, file-app runtime `.app-warn`/`.app-err` bars, `.ae-toggle` Fill-page button + `.doc.app-doc.app-fill` viewport mode, responsive stacked layout), `home.css` (view frame `.view.on`, home search, workspace cards grid), `subspaces.css` (subspace form context/errors; workspace/home/modal structures are reused for tickets, grids and the New subspace form).

The editor has its own fully scoped `loomy-editor.css` (tokens duplicated, `.loomy-editor .bn-*` overrides, custom blocks, tables, code block with language select, syntax highlighting `.shiki`, toggle/collapsible/tabs, debug drawer, icon picker).

Icons: `index.html` loads Material Symbols Rounded from Google Fonts (`display=block`); `.msr` spans render ligatures. The `docs/project-highlevel-style-theme.md` describes a planned self-hosted subsetted font + boot gate (`main.tsx` waits for `document.fonts.load`, 4 s fallback) — **not applied** to the current source.

## 14. State management summary

| Concern | Store | Persistence |
|---------|-------|-------------|
| Server data (workspaces/pages/trees) | TanStack Query cache (`queryClient`) | mock world → localStorage via `persist.ts` |
| UI session (tabs, active tab, dirty/editing flags) | Zustand (`features/tabs/store.ts`) | none (session only) |
| Split editor (right page) | Zustand (`features/tabs/splitStore.ts`) | none (session only) |
| Modal open/closed (new-workspace, new-app, app-files, subspace create) | Zustand (`newWsStore`, `appFormStore`, `subspaceUiStore`) | none |
| Subspaces + page membership | `lib/subspaces.ts` (`useSyncExternalStore`) | `localStorage` key `loomy-subspaces-v1:<wsId>` |
| Per-app runtime data (file-app localStorage bridge) | `lib/appStorage.ts` | `localStorage` key `loomy-appdata-v1:<pageId>` |
| Per-page app viewport pref (Fill page) | `PageView` local state | `localStorage` key `loomy-appfill-v1:<pageId>` |
| Per-page editor mode (rich/Markdown) | `LoomyEditor` local state | `localStorage` key `loomy-editor-mode-v1:<pageId>` |
| Per-page font | `PageView` + `LoomyEditor` local state | `localStorage` key `loomy-page-font-v1:<pageId>` |
| Theme | (planned `lib/theme.ts`, not present) | — |

TanStack Query keys: `['workspaces']`, `['tree', wsId]`, `['content', pageId]`, `['embed', pageId]`, `['me']`. `appFormStore` also holds `filesPageId` / `openAppFiles(pageId)` / `closeAppFiles()` for the App files modal.

## 15. Dev/production operational notes

- `npm run dev` → Vite on `:3000` (`strictPort: true`; a zombie server fails loudly instead of drifting).
- `npm run build` → `tsc --noEmit && vite build`. Passes cleanly as of 2026-12-18 (0 TypeScript errors).
- Fresh-bundle guard (`main.tsx` + `vite.config.ts` `/__loomy_version` + `Cache-Control: no-store`): each bundle stamps `__APP_VERSION__`; on boot the app asks the server its live version and self-reloads on mismatch, with a `?loomyV=` loop guard.
- Mock data persists in `localStorage` key `loomy-demo-v1` (`WORLD_VERSION=3`); bumped when body format or world shape changes (0.9.0 contenteditable→BlockNote HTML, 0.9.2 one empty workspace). In-page file-app source (`files`/`entry`/`source`) rides along inside `PageInfo.app` in this snapshot; per-app runtime storage lives in separate `loomy-appdata-v1:<pageId>` keys, and additive subspace definitions/membership live in `loomy-subspaces-v1:<wsId>` (unassigned pages implicitly mean General). `mockApi.ts`/`mockData.ts`/`persist.ts` remain byte-for-byte untouched by the file-app feature (additive endpoints live in `lib/appFilesApi.ts`).
- `index.html` requires internet (Google Fonts); fonts are not self-hosted in the current source.

## 16. Iteration history (from web/README.md)

- **0.11.0** (2026-12-18): **Tab drag-and-drop enhancements** — (1) Tab reordering: drag tabs horizontally within the tab strip to reorder them (native HTML5 DnD, visual feedback with opacity + border highlights, `reorderTabs` store action); (2) Sidebar → tab strip: drag a page from the sidebar page tree onto the tab strip to open it as a new tab (custom `application/x-loomy-page` MIME type, cross-workspace protection, visual drop zone highlight). Both features are purely client-side session state; no mock backend changes.

- **0.10.0** (current package version; see §9): micro-app pages with hosted-URL registration (sandboxed iframe, §4.5 contract) **and in-page file apps** — HTML/CSS/JS editor modal (`AppFilesModal`), runtime compiler + CSP + opaque-origin sandbox + per-app storage bridge (`microAppRuntime.ts`, `appStorage.ts`, `appFiles*.ts`), source toggle in `NewAppForm`. Follow-up refinements: instant file delete in the editor (no confirm), **Open in tab** standalone runner (full browser APIs outside the sandbox, shared storage namespace + limits), per-page **Fill page**, and a page-chrome redesign — no breadcrumbs or headline rules, secondary actions consolidated into a shared ⋯ menu, formatting toolbar above the title, delayed tab-hover paths with URL copy, app embed headers serving as the app page header, first-edit title placeholder/tighter spacing, page/app counts removed, and the editor's +v menu (HTML/JSON export submenu + optional Markdown Mode with rendered publish and a per-page persisted mode preference). Editor additions also include per-page font families (Consolas-fixed code), published Shiki syntax highlighting, reliable code-copy feedback, and stock-styled block-insert menu rows. The workspace model now includes optional General/explicit subspaces with workspace-style cards/forms, filtered homes/sidebar trees, automatic page/app/PDF subspace inheritance, conditional Create Workspace/Create subspace actions, an All Subspaces switcher, and subspace-aware breadcrumbs. Rich-text headings have copy-to-clipboard section links (quiet grey hover icons), toggle expansion and hash scrolling; closing a subspace's last tab returns to that subspace's home. A session-only VS Code-style split editor supports two pages side by side with tab split controls and duplicate/close reconciliation. `mockApi.ts`/`mockData.ts`/`persist.ts` untouched.
- **0.9.2** (last documented in README): code-block language dropdown, unified 2×3 table, side menu "+", drag-panel color picker, toolbar reorganization, one empty workspace (demo world dropped), smooth toggle animation (320 ms), smooth scrolling.
- **0.9.1**: DOM-based `decorateBody` (structure lost after publish round), frozen headline, title focus, Cancel beside Publish, no empty pages rule.
- **0.9.0**: BlockNote editor integration (POC copied verbatim), old `EditorBar` retired.
- **0.8.1/0.8.2**: dead-link reconciliation, demo world persistence via localStorage, fresh-bundle guard, `Cache-Control: no-store`, strictPort.
- **0.8.x and earlier**: contenteditable + `EditorBar` (execCommand) editor, stubbed block inserts.

## 17. Deliberately stubbed / next iterations (from web/README.md)

1. Real block editor migration status: **done** — BlockNote POC is now the page editor (`EditorBar` deleted).
2. Micro-app pages runtime: **two sources done** (0.10.0) — hosted URL iframe contract + in-page file apps (compiler, opaque-origin sandbox, CSP, storage/error bridge, App files editor). Remaining: real backend persistence / `micro_apps` + `page_embeds` tables and richer app-to-Loomy APIs; mock backend unchanged.
3. Calendar / ToDo views (Topbar stubs toast "a later iteration").
4. Full-text search (Ctrl+K + search box stubs toast "next iteration"; M4 Postgres FTS planned).
5. "Design tokens" drawer.
6. Real backend (FastAPI/Supabase): replace `mockApi.ts` bodies with `fetch()` (the mock backend is intentionally untouched until then). The unused parallel `api.ts` layer was removed; a fresh API layer will be designed when the backend exists, including real `subspaces` storage and page-to-subspace assignments.
7. M1 auth (Supabase Google sign-in): the unused `SignInButton`/`useSession` stubs were removed; auth UI must be built when M1 starts.
