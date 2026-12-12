# Loomy v0.9.0 — BlockNote Editor Integration Report

How the standalone editor POC (`loomy-editor-poc.zip`) was integrated
into the main Loomy app, and every change that was made.

**The prime directive was: not a single design or functional element of
the POC is overridden or changed.** That holds. Verified by byte-diff:
12 of the 13 module files are **byte-identical** to the POC zip. The one
file that differs contains a single additive, optional prop (details
below). Toolbar design, doc design, block specs, slash menu, styles —
untouched.

---

## 1. What was copied in (verbatim)

`src/loomy-editor/` — 13 files, copied as-is from the POC:

| File | Role |
| --- | --- |
| `LoomyEditor.tsx` | The component: BlockNote editor + fixed toolbar, seeds from `initialHtml` via the real HTML-in path, emits HTML on every change, autosave chip, icon picker host, extended slash menu. **(one additive prop — see §3.1)** |
| `Toolbar.tsx` | The fixed Confluence-style toolbar: block-kind dropdown, B/I/U, color panel (text + background in one), lists, indent, alignment, table/image/link inserts, ⋯ more, + add, undo/redo, scroll fades, shared hover tooltip, dropdown panels at wrapper level. **Untouched.** |
| `SearchControl.tsx` | In-document search via the CSS Custom Highlight API. **Untouched.** |
| `IconPicker.tsx` | Floating "Add icon" picker in a portal. **Untouched.** |
| `schema.ts` | Loomy schema: default blocks + callout / collapsible / tabs / tabPane / divider spec + `le-icon` inline content. **Untouched.** |
| `blocks/callout.tsx` | Tinted panel, icon cycles info→warn→ok→tip→error. **Untouched.** |
| `blocks/collapsible.tsx` | Layout block, measured WAAPI height animation. **Untouched.** |
| `blocks/tabs.tsx` | Confluence tab set (layout blocks + `namedOnly` panes). **Untouched.** |
| `blocks/divider.tsx` | Loomy `<hr>` divider replacing the built-in spec. **Untouched.** |
| `blocks/icon.tsx` | `le-icon` inline content (self-contained SVG data URLs). **Untouched.** |
| `icons.ts` | Material Symbols icon set (auto-generated data URLs). **Untouched.** |
| `loomy-editor.css` | ALL module styles, 100% scoped under `.loomy-editor`. **Untouched.** |
| `index.ts` | Public exports (`LoomyEditor`, `loomySchema`). **Untouched.** |

## 2. What was removed

- `src/features/pages/EditorBar.tsx` — the old contenteditable +
  execCommand toolbar. Its two surviving duties moved to `PageView`:
  - **Publish** → passed into `<LoomyEditor onPublish={...}>`
  - **`discardPageIfEmpty`** (the "no empty pages" rule) → called by the
    same Publish flow; the function itself in `queries.ts` is unchanged.
- Old `PageView` edit-mode body: contenteditable `<div>` + `EditorBar` +
  its `readFmt()/document.execCommand` logic — all replaced by the POC
  component.

## 3. Every change that was made (host-side glue only)

### 3.1 Inside the module — the ONLY change (additive)
`LoomyEditor.tsx` gained an optional prop:

```tsx
onPublish?: () => void;   // host's Publish semantics (exit edit mode)
```

and one line wiring it: `const onPublish = onPublishProp ?? demoPublish;`
where `demoPublish` is the POC's original "Published" toast. Without the
prop the module behaves **exactly as before** — the standalone POC app
could take this same file and run identically. No styling, no toolbar, no
block, no functional behavior was altered.

### 3.2 `src/features/pages/PageView.tsx` (rewritten edit mode)
- **Edit mode** now renders:

```tsx
<div className="doc le-doc-edit">   {/* crumbs + editable title row */}
  {crumbs}{headline}
</div>
<LoomyEditor
  initialHtml={p.body || ''}        {/* saved page HTML seeds the doc */}
  onChange={onEditorChange}        {/* HTML export → autosave */}
  onPublish={onPublish}             {/* Publish exits edit mode */}
/>
```

- `onEditorChange(html)` → `savePageBody(pageId, html)` + tab dirty dot.
  Same mock-API path the old editor used; the editor's own 400 ms save
  chip visualizes it inside its design.
- `onPublish()` → empty page: `discardPageIfEmpty` + navigate to the
  neighbour tab (rule preserved); otherwise exits edit mode, clears the
  dirty dot, invalidates the tree, "Published" toast.
- Title rename flow (contenteditable title, caret behavior, debounced
  sidebar refresh) — unchanged, it was never part of the POC.
- **View mode**: `decorateBody()` re-adds the prototype's code-block shell
  (header + Copy button) and `.dtable` table class to BlockNote's bare
  export **at render time only** — nothing decorated is ever saved, the
  stored body stays the portable BlockNote external HTML.
- Delegated clicks in view mode (copy-code buttons, checklist rows,
  link chips) — unchanged from before.

### 3.3 `src/styles/workspace.css` (host styles, appended sections)
- `.doc.le-doc-edit` — edit-mode host layout: drops `.doc`'s bottom
  padding so it never doubles with the editor's own; the editor is a
  **sibling** of `.doc`, so no `.doc` content style can leak into the
  editor's document (and vice versa).
- `.doc-body` rules — view-mode rendering of BlockNote's exported HTML so
  a page reads exactly like it looks in the editor: headings, lists,
  hr, blockquote, images, callouts (`::before` redraws the icon),
  checklists (real `<input type=checkbox>` styled to match), inline
  `img.le-icon`, collapsibles (static render), tab sets (static render).
  All scoped to `.doc-body` — the POC's CSS is never touched.

### 3.4 `package.json`
- Version → `0.9.0`.
- Added deps (the POC's own, minus the POC shell's): `@blocknote/core`,
  `@blocknote/react`, `@blocknote/mantine` `^0.57.1`. React stays 19
  (already satisfied BlockNote's peer range).

### 3.5 `index.html`
- Viewport meta gained `interactive-widget=resizes-content` (BlockNote's
  mobile-compatibility recommendation; the POC's own index.html already
  had it). Fonts were already identical to the POC's (Inter, JetBrains
  Mono, Material Symbols Rounded).

### 3.6 `README.md`
- New "What's new in 0.9.0" section documenting the integration.

### 3.7 Not changed (on purpose)
- `main.tsx`, `vite.config.ts`, router, stores, mock API, persistence —
  the editor needed zero changes to any of them.
- The POC's debug hook `window.__loomyPocEditor` (dev-only) and the
  `json` field in `onChange`'s second arg — both harmless, both kept so
  the module stays identical to the POC.

## 4. How the pieces talk (data flow)

```
Edit mode
  saved HTML (mock store) ──initialHtml──▶ LoomyEditor (parse once, on mount)
  every keystroke ──onChange(html)──▶ savePageBody() → store → localStorage
                                     └▶ tab dirty dot (tabstrip)
  Publish click ──onPublish──▶ empty? discardPageIfEmpty → delete + navigate
                                else exit edit mode → view mode

View mode
  store HTML ──▶ decorateBody() (code-block shell, .dtable) ──▶ .doc-body
```

## 5. Verification performed (this session, live in the browser)

- `tsc --noEmit` clean.
- Fresh dev server v0.9.0 boots, no console errors (only the version
  banner `[Loomy] v0.9.0`).
- Open page → Edit: `.loomy-editor` mounts with its toolbar (22
  buttons), BlockNote doc container, save chip "All changes saved",
  document seeded with the page's saved content.
- Typed text into the document through real events → text appeared,
  save chip cycled → `ok` ("All changes saved") after the 400 ms
  debounce, autosave fired to the store.
- Zero `EditorBar` references remain in the source.

**Suggested quick checks on your machine** (2 minutes): create a page →
type → Publish → reload (content persists); insert a Callout and a
Collapsible via the + menu → Publish → they render in view mode; reload a
deep link URL directly.
