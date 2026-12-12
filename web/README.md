# Loomy Web — v0.9.2: code languages, table layout, side-menu "+", smooth toggles

React + TypeScript + Vite rebuild of the **Loomy prototype v0.4**
(`GLM_v4.html`), step by step. Every iteration keeps the
prototype's exact structure, class names and CSS rules — copied,
not re-invented.

No backend yet. All data comes from `src/lib/mockData.ts` through a
fake API (`src/lib/mockApi.ts`) that behaves like real HTTP calls.

## Run it

```bash
npm install
npm run dev      # opens on http://localhost:3000
```

Requires internet (fonts + icons load from Google Fonts, same as
the prototype).

## What's new in 0.9.2 — the editor round-2 fixes

**Bugs fixed** (all reported from live testing):

- **Code block language dropdown**: the header had no way to pick a
  language while editing, so every block stayed "text" after publish.
  The default `codeBlock` spec is now re-registered through BlockNote's
  own factory with a `supportedLanguages` list (~35 languages,
  `blocks/languages.ts`) — BN renders a native `<select>` in the block
  header, re-skinned as a Loomy chip (always visible, mono font, caret).
  Picking a language goes through BN's own `updateBlock`, so the choice
  exports (`data-language`) and survives publish → view → re-edit.
- **Table layout consistency**: the toolbar's Table button inserted a
  2×2 table WITH a header row and pre-filled "Column 1/2" cells, while
  /table inserted BN's 2×3 empty one. Both paths now insert the exact
  same table: 2 rows × 3 columns, no header row, nothing pre-filled
  (`makeTableBlock()` in Toolbar.tsx, reused by the /table item which
  replaces BN's default).
- **Table width / column retention**: editor tables are no longer
  stretched to 100% of the page — BlockNote's natural widths apply
  (120px min per column, colgroup px honored), the wrapper is capped
  at the page width, and anything wider scrolls horizontally inside
  the block. In view mode the same rule: `decorateBody` wraps each
  published table in a `.le-tbl-scroll` clipper (max page width +
  horizontal scroll), and the exported colgroup px widths drive a
  fixed table layout instead of the old `width: 100%` stretch.
- **Side menu "+"**: the add-block button hung ~17px past the editor's
  box, directly under the host app's sidebar resize grip — half hidden
  and its clicks eaten. The menu is nudged back inside the editor, and
  BN's floating z-index base is raised above the host's grip. The "+"
  now opens a small popover with **Add block above / Add block below**
  (no BlockNote internals — the hovered block is found geometrically
  from the button position, and the insert goes through the public
  editor API). Typing "/" in the new block still opens the insert menu.
- **Drag-panel color picker**: restyled from a vertical labeled list
  into the SAME chip grid as the top toolbar panel (5-column grid,
  "Text"/"Background" section labels, icon-only chips, ring on the
  active color) — via mantine's stable data attributes, so BN's own
  set/checked logic keeps working.

**Enhancements**:

- **Toolbar reorganization**: the block inserts that lived in the "+"
  dropdown (Icon, Callout, Collapsible, Divider, Code block) moved
  into **more formatting (⋯)**. The "+" keeps a chevron so it reads as
  a dropdown, and its panel is intentionally empty — reserved for the
  features you'll define next.
- **One empty workspace**: all demo workspaces/pages are gone — the
  app starts with a single empty "My Workspace" (rename/add pages via
  Create). The demo world version was bumped (3), so old localStorage
  snapshots are dropped once on first load.
- **Smooth toggle animation**: BN toggles (list items AND toggleable
  headings) now expand/collapse with the same 320ms measured-height
  motion as the Collapsible block — in the editor via a delegated
  WAAPI handler that intercepts BN's own click flow (state + localStorage
  flags stay exactly BN's), and in view mode via the same delegated
  summary-click animation used for collapsibles.
- **Smoother scrolling**: the document area scrolls with
  `scroll-behavior: smooth`, so caret jumps and programmatic scrolls
  glide instead of teleporting.

Round-trips verified live: /table + toolbar table identical (2×3,
empty), language picked in the header exports and renders after
publish, published tables keep colgroup widths and scroll instead of
stretching, toggles open/close smoothly in both modes and start
collapsed in view mode.

## What's new in 0.9.1 — the "structure lost after publish" round

Bug reports from editing a page full of every block type, then
publishing: table widths/borders gone, code block rendered as inline
code, toggles expanded with a bullet and a misaligned title, empty
lines showing "￼", tab sets collapsed into stacked text, collapsibles
ignoring their state. One root cause: the view-mode decorator was
regex-based, but BlockNote's exports carry attributes the regexes
never anticipated. `decorateBody()` is now DOM-based (DOMParser) and
rebuilds each construct from the REAL export shapes (dumped live from
the running editor):

- **Tables** keep their exported `<colgroup>` widths and get the
  editor's own table design (bg-sub header rule, bottom-only row
  separators) instead of being force-classed `.dtable`
  (width:100% + hidden borders destroyed both).
- **Code blocks**: BN exports `<pre data-language="x">` — the old
  `<pre><code` regex never matched, so the code fell through to the
  inline `.doc code` chip style. Now wrapped in the prototype's
  codeblk shell (language label + Copy button).
- **Toggle lists**: BN always exports `<details open>` (its collapse
  state is editor-UI state, not content), inside `<li>` — expanded,
  with a bullet. Now collapsed by default, no bullet, chevron +
  title on one line, click = native disclosure toggle.
- **Empty lines**: BN exports empty paragraphs as `<p>￼</p>` (U+FFFC
  placeholder) — now rendered as real empty lines and stripped
  everywhere else; `htmlToText` ignores them too, so a page with
  only Enter-presses still counts as empty (the discard rule works
  again).
- **Tab sets**: the export carries `data-active-tab` + panes; view
  mode now rebuilds REAL tabs (header buttons + panes, switching via
  the delegated click) instead of a static stacked render.
- **Collapsibles**: `data-collapsed` / `data-summary` from the export
  are rebuilt as a real `<details>` — state honored, click toggles.

New UI:

- **Frozen headline**: the title row pins to the top of the scroll
  area in view mode; in edit mode the whole crumb+title block pins
  and the editor's own sticky toolbar docks below it
  (`--le-head-h` measured live). Crumbs scroll away, title never.
- **Title focus**: the UA's black contenteditable focus rectangle is
  gone; only the prototype's blue underline remains.
- **Cancel beside Publish** (editor toolbar, host-requested):
  restoring what the page was when Edit was clicked (snapshot per
  edit session) — or, on a brand-new page that was never published,
  abandoning the page entirely. Destructive cases ask first.

Round-trips verified: table widths/languages/toggle/tabs/collapsible
state all survive publish → re-edit, and legacy (prototype-template)
pages render untouched.

## What's new in 0.9.0 — the BlockNote editor integration

The editor POC built in a separate chat (`loomy-editor-poc`) is now
the app's page editor. `src/loomy-editor/` is the POC's module
copied **verbatim** — toolbar design, document design, custom blocks
(callout / collapsible / tabs / divider / inline icons), slash menu,
search, icon picker, save chip: nothing overridden.

- **Edit mode** (Create page or Edit on a note): the page title row
  sits above a full-bleed `<LoomyEditor>` exactly like the POC's
  page layout. Content seeds from the saved page HTML
  (`initialHtml`), every keystroke exports HTML through `onChange`
  into the same autosave path the old editor used, and **Publish**
  exits edit mode (an empty page is still auto-discarded — the
  "no empty pages" rule is untouched).
- **View mode**: the saved body is BlockNote's external HTML. A
  render-time `decorateBody()` re-adds the prototype's code-block
  shell (header + Copy button) and `.dtable` table class, and
  `.doc-body` CSS renders callouts, checklists, inline icons,
  collapsibles and tab sets exactly like the editor's doc design.
  Nothing decorated is ever saved — the stored body stays portable.
- **The one module change** (additive only): `LoomyEditor` gained
  an optional `onPublish?: () => void` prop so the host app can
  wire Publish to its own exit-edit-mode flow. When it is not
  passed, the POC's original "Published" demo toast runs — the
  standalone module still behaves exactly as before.
- **The old editor is retired**: `EditorBar.tsx` (contenteditable +
  execCommand toolbar) is deleted; `PageView` owns the title flow it
  always had.
- Page bodies saved by the old editor still open (HTML-in is
  HTML-in); round-trips through the new editor store the portable
  BlockNote export.

## What's new in 0.8.1 — the “auto reload to home page” bug round


Two bugs reported while the editor POC runs in a separate chat:

1. **“After some idle time the app showed the home page while the URL
   still said /w/dsa/arr.”** Three layers, all fixed:
   - **Dead links never silently render a different screen anymore.**
     `WorkspaceView` now reconciles the URL against the data once the
     workspace list has loaded: unknown workspace → back to
     `/workspaces`; unknown page → that workspace's home; a page that
     lives in another workspace → the URL moves to the page's real
     workspace. Every redirect is `replace` + an explanatory toast —
     the URL you see is always the screen you're on, no exceptions.
   - **The demo world now survives reloads.** The trigger behind the
     report was a reload you didn't choose: Chrome's Memory Saver / an
     OS sleep discards idle tabs and reloads them on return — and the
     mock world (JS module memory only) reset to seed, so links to
     pages created during the session became dead ends. All of
     `WORKSPACES` / `TREES` / `PAGES` now persist through
     `src/lib/persist.ts` into localStorage (`loomy-demo-v1`,
     versioned): every mockApi mutation schedules a debounced save,
     plus `pagehide` / tab-hidden safety nets. First visit seeds;
     every later load restores the saved world.
   - **Reset affordance** — avatar menu (top right) → “Reset demo
     data” wipes the snapshot and reloads into the pristine seed
     (with a confirm). It detaches the world before reloading so the
     `pagehide` safety net can't resurrect the data it just deleted.
2. **“After restarting `npm run dev` the app runs OLD code (old toasts!)
   until a force refresh.”** That is the browser, not the app: a
   long-lived tab keeps executing the JS it already loaded — clicking
   around never re-fetches code. Vite's HMR auto-reload only fires when
   its websocket connection is alive through the restart. The fix is
   one habit: **after (re)starting the dev server, press F5 once in the
   tab.** Plain F5 is enough — Vite serves everything `no-cache`.
   `vite.config.ts` now also sets `strictPort: true`, so a second dev
   server fails loudly with “Port 3000 is already in use” instead of
   drifting to :3001 and quietly serving yet another version.

## What's new in 0.8.2 — the stale-bundle round

The follow-up reports made the picture complete: the “auto reload to
home page but the URL unchanged” and the “first load runs OLD code
until force refresh” were **one bug, not two** — an old bundle still
being served by a cache layer between the browser and the dev server
(the browser's HTTP cache, a proxy, the preview gateway). Old bundles
predate the react-router migration, so under any URL they render
whatever they want — exactly the home-page-under-`/w/dsa/dp` symptom.
The router itself was verified correct: cold deep link, reload,
dead workspace and dead page links all keep URL and view in sync
(redirects rewrite the URL, never silently swap the view).

Three hardenings so a stale load can no longer survive:

- **`Cache-Control: no-store` on every dev response**
  (`vite.config.ts` → `server.headers`). Nothing between the browser
  and the dev server is allowed to *store* a response, so a page load
  always re-fetches — the browser can never boot yesterday's bundle.
- **Fresh-bundle guard** (`main.tsx` → `guardAgainstStaleBundle`).
  Each bundle carries its version (`__APP_VERSION__`, stamped from
  `package.json` at transform time). On boot it asks the dev server,
  via `/__loomy_version` (served `no-store`, cache-busting URL, read
  fresh from disk per request), what version is live NOW. Mismatch →
  one reload with a `?loomyV=<serverVersion>` marker. The marker
  doubles as the loop guard: if even the rescue reload comes back
  stale, the app warns in the console and stops — it never
  ping-pongs. When versions agree the marker is stripped again.
- **Boot loading state** (`WorkspaceView`). While the workspace list
  is arriving on a cold deep-link load, the view now shows an explicit
  “Loading workspace…” spinner instead of a silent blank — the view is
  booting, never some other screen under the same URL.

Diagnosing “am I on the current version?” is now one glance:
the console prints `[Loomy] v<version>` on every boot.

## URL structure (react-router, client-side)

| URL | Screen |
| --- | --- |
| `/workspaces` | workspaces home — the card grid (canonical; `/` redirects here) |
| `/w/:wsId` | a workspace's welcome page |
| `/w/:wsId/:pageId` | one page open as the active tab |
| anything else | redirects to `/workspaces` |

- Every screen has its own path, so **refresh, back/forward, bookmarks
  and copy-link all work** (like Confluence's per-page URLs).
- Unknown paths **redirect** (they never render the home view under a
  foreign URL) — the URL you see is always the screen you're on.
- The open tabs are session state; the URL only records the active page.
  A deep link simply opens that page as a new tab.

## What works in this iteration

### Editor polish (the draft editor's usability round)

- **Hover labels** on every toolbar control (Undo, Bold, Heading 1,
  Checklist, Table…) — one floating tooltip for the whole bar,
  positioned from the hovered button's rect. It lives on the editor
  bar, not inside the toolbar, because the toolbar's own
  `overflow-x` would clip a per-button CSS tooltip.
- **Active-format highlight** — the button for the format under the
  caret lights up (blue), Confluence/Word style. Driven by the
  document's `selectionchange` event → `queryCommandState` for the
  inline formats and `queryCommandValue('formatBlock')` for H1/H2.
- **H1 / H2 toggle** — clicking the heading you are already in
  returns the block to normal text (`formatBlock` only ever *sets*
  a block, so the toggle reads the current block live from the DOM
  and falls back to `<p>`).
- **Bigger toolbar + tab-strip icons** (29→31px buttons, 17→19px
  glyphs) — the prototype's toolbar read as a whisper.

### Layout fix: the flex chain is whole again

React mounts the app into `#root`, which the prototype didn't have —
and `#root` had no height binding, so `body`'s `height: 100vh; overflow:
hidden` chain broke at the first link: `.ed-scroll` grew with its
content (pages were **not vertically scrollable**) and every Enter
stretched the whole flex **row, sidebar included**. `#root` now
continues the column (`flex: 1; min-height: 0`), and both symptoms
are gone.

### Sidebar drag-resize + icon rail (prototype parity, was stubbed)

- Invisible 7px **grip** on the sidebar's right edge (blue hint on
  hover): **drag to resize** 56–280px, **double-click to reset**.
- Below 72px the sidebar folds into an **icon rail** — labels hide,
  icons centre, exactly like the prototype's `.rail` mode.
- The collapse button (footer) and its expand rail still work as
  before; drag state lives in a ref so mousemove never re-renders.

### Carried over from iteration 4

### Pages now have real content (view + edit)

- Every seeded note page renders its actual body from the prototype's
  `<template>` blocks — headings, lists, callouts (info / warn / ok /
  tip / error), checklists, data tables, code blocks with syntax
  colors, link chips, child-page cards, status pills.
- Interactive bits inside bodies work through one delegated click
  handler: **Copy** buttons on code blocks (clipboard + toast),
  checklist rows toggle, link chips and page cards navigate.
- Reading time in the byline is computed from the body
  (words / 200, like the prototype's `tplWords`).
- **Edit** turns the title *and the body* into contenteditable
  regions. Typing autosaves on every keystroke (mock
  `PUT /api/pages/:id/content`) — the same model the title already
  used — while the save chip flips *Saving… → All changes saved*.
- The toolbar's inline formats are real: undo/redo, **B** / *I* / U /
  S, H1 / H2, bullet & numbered lists, horizontal rule — via
  `document.execCommand` on the body's selection. Block inserts
  (code block, table, callout, link, image, the `/`-menu) stay stubbed
  until the block editor arrives with the backend (design doc §4.4).
- Publish exits edit mode and keeps the (already saved) content;
  Cancel exits edit mode and also keeps it — the draft was autosaved
  on every keystroke, exactly like the design doc's editor model.
  Revision history (real undo) comes with the backend.

### No empty pages are kept (new rule)

A page whose title is still *Untitled*/blank **and** whose body has
no text is an accidental shell. It is discarded automatically the
moment you leave it — navigating to another page, closing its tab,
switching workspaces, or hitting Cancel/Publish without typing. The
tab disappears, the tree row disappears, and a quiet toast explains
it. A page with a real title *or* any body text (or children) is
always kept.

### Workspace creation, with a group

- The **New workspace** modal (name, icon, color, description —
  prototype form) is live, from the home page buttons, the workspace
  switcher dropdowns and the Create menu.
- New field on top of the prototype: **Group** — a segmented
  Study / Career / Personal picker that decides which home-page
  section the workspace card lands in.
- After creating, you're dropped straight into the fresh space;
  the welcome page, tree and Create flow are all real there.

### Carried over from earlier iterations

- URL routing per the table above (refresh-safe, deep-linkable)
- Workspace switching: home cards, top-bar dropdown, sidebar dropdown
- Page tree: expand / collapse, collapse-all, sidebar collapse to
  rail, active-page highlight, ancestors auto-expand on deep links
- Tabs: click a tree row / card / recent row → tab opens, URL
  updates; close (click / middle-click) falls back to the neighbour;
  workspace switch clears the tab bar
- **Add page** — topbar Create and the tab-strip `+` create under the
  page you're viewing (top level when no page is open); the sidebar
  footer Add-page always creates at top level. New pages open in edit
  mode, and empty ones are auto-discarded (see above).
- Create dropdown, search focus (Ctrl+K), toasts, dd-panel
  click-outside retraction

## Map: prototype → React

| Prototype | Here |
| --- | --- |
| `:root` tokens + base CSS | `src/styles/tokens.css` |
| shared parts (buttons, chips, toasts…) | `src/styles/shared.css` |
| veil + modal + form fields CSS | `src/styles/modal.css` |
| page-body CSS (callouts, tasks, tables, code…) | `src/styles/workspace.css` |
| `<header class="topbar">` | `src/components/layout/Topbar.tsx` + `topbar.css` |
| `renderHome()` | `src/features/workspaces/WorkspacesHome.tsx` + `home.css` |
| `ddHTML()` (workspace switcher) | `src/features/workspaces/WorkspaceMenu.tsx` |
| `openNewWsForm()` + group field | `src/features/workspaces/NewWorkspaceForm.tsx` (+ `newWsStore.ts`) |
| `<aside class="sidebar">` + tree | `src/components/layout/Sidebar.tsx` + `sidebar.css` |
| `welcomeHTML()` | `src/features/workspaces/WelcomePage.tsx` + `workspace.css` |
| `#tabstrip` | `src/features/tabs/TabStrip.tsx` (store: `store.ts`) |
| `<template id="tpl-*">` page bodies | `src/lib/pageTemplates.ts` |
| `renderContent()` body + `#docBody` | `src/features/pages/PageView.tsx` |
| `#editorbar` toolbar | `src/features/pages/EditorBar.tsx` |
| `state` (`view`, `ws`, `page`) | the URL (react-router) — the source of truth |
| `WS` / `TREE` / `PAGES` | `src/lib/mockData.ts` |
| — (new in 0.8.1) | `src/lib/persist.ts` — localStorage snapshot of the mock world |

## How data flows (the pattern we'll reuse everywhere)

```
mockData.ts → mockApi.ts → queries.ts (useWorkspaces…) → component
(raw data)    fake fetch    TanStack Query hooks         renders it
```

When the real backend exists: replace the bodies of the functions in
`mockApi.ts` with real `fetch()` calls. **No component changes.**
(`queryClient` now lives in `src/lib/queryClient.ts` so non-component
code — the empty-page discard — can invalidate queries too.)

## Mock-data caveats (until the real backend)

- The demo world persists **in your browser's localStorage** (key
  `loomy-demo-v1`) — workspaces, pages, trees and edits survive reloads
  and tab discards. It is per-browser, per-origin: another browser or
  another port starts fresh, and “Reset demo data” (avatar menu) puts
  the pristine seed back. If localStorage is unavailable the app falls
  back to seed-per-load.
- Body HTML round-trips through the contenteditable as-is in the
  mock world (same trust level as the prototype). The real editor
  decision (BlockNote, with a standalone POC in progress) is its own
  iteration — see “Deliberately stubbed” below.
- If the app ever shows the home view under a wrong URL after pulling
  new code: kill old `npm run dev` processes (with `strictPort` a
  zombie server now fails loudly instead of hiding on another port)
  and refresh the tab once — a long-lived tab runs the JS it loaded,
  not what's on disk.

## Deliberately stubbed (next iterations)

1. **The real block editor** — the draft is `contenteditable` +
   `document.execCommand` (deprecated API, no document model). The
   next iteration migrates to **BlockNote** (MIT, Notion-style block
   editor on ProseMirror) — chosen over TipTap/Lexical for the
   fastest path to tables, images, markdown and custom blocks. A
   standalone styling/feature POC is being built first, then wired
   into PageView with minimal changes.
2. Micro-app pages (Question Tracker, Pipeline Status, BFS/DFS
   Visualizer, Interview Q&A) — sandboxed runtime + own storage
3. Calendar / ToDo views
4. Full-text search
5. "Design tokens" drawer
