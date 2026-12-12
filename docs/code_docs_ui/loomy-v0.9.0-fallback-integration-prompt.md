# Fallback prompt — hand this to another AI if this session dies

> Context: Loomy is a React 19 + Vite + TypeScript app at
> `/home/z/my-project/loomy/web/` (currently v0.9.0). A standalone
> BlockNote editor POC (`loomy-editor-poc.zip`, originally in the upload
> folder; an extracted copy is at `/home/z/my-project/poc-staging/`)
> was already integrated into it. This prompt lets you verify or redo
> that integration.

## Prompt starts here

You are finishing/verifying the integration of a standalone BlockNote
text-editor module into the Loomy app. Work in
`/home/z/my-project/loomy/web/`.

**Iron rule: the editor module is the user's stabilized POC — not a
single design or functional element may be overridden or changed.
Only peripheral, host-side glue is allowed.**

### Current state (what should already be true — verify, don't redo)

1. `src/loomy-editor/` (13 files: LoomyEditor.tsx, Toolbar.tsx,
   SearchControl.tsx, IconPicker.tsx, schema.ts, icons.ts,
   loomy-editor.css, index.ts, blocks/{callout,collapsible,divider,
   icon,tabs}.tsx) is the POC's module. Verify with:

   ```bash
   diff -rq /home/z/my-project/poc-staging/src/loomy-editor \
            /home/z/my-project/loomy/web/src/loomy-editor
   ```

   Expected: ONLY `LoomyEditor.tsx` differs. If anything else differs,
   restore it from the staging copy. The allowed diff in
   `LoomyEditor.tsx`: an optional prop `onPublish?: () => void` was
   added to `LoomyEditorProps` and wired as
   `const onPublish = onPublishProp ?? demoPublish;` where
   `demoPublish` is the POC's original toast behavior. Nothing else.

2. `package.json`: version `0.9.0`; deps include `@blocknote/core`,
   `@blocknote/react`, `@blocknote/mantine` ^0.57.x; react 19.
3. `src/features/pages/EditorBar.tsx` must NOT exist (old execCommand
   toolbar, retired).
4. `src/features/pages/PageView.tsx`: edit mode renders
   `<div className="doc le-doc-edit">{crumbs}{headline}</div>` followed
   by `<LoomyEditor initialHtml={p.body || ''} onChange={onEditorChange}
   onPublish={onPublish} />`; view mode renders
   `<div className="doc-body" onClick={onBodyClick}
   dangerouslySetInnerHTML={{ __html: decorateBody(p.body || '') }} />`.
   `onPublish` keeps the "no empty pages" rule
   (`discardPageIfEmpty` from `./queries`), then exits edit mode.
5. `src/styles/workspace.css`: contains `.doc.le-doc-edit` host layout
   and `.doc-body` view-mode styles (callouts, checklists, le-icon,
   collapsibles, tabs, code-block shell, dtable).
6. `index.html` viewport meta includes
   `interactive-widget=resizes-content`.

### If the integration is missing (redo it from the POC)

1. Copy the POC module verbatim:
   `cp -r /home/z/my-project/poc-staging/src/loomy-editor
   /home/z/my-project/loomy/web/src/`
2. Apply the single additive prop to `LoomyEditor.tsx` (see state
   item 1) — or skip it and wire Publish yourself if you must not touch
   the file (then hide the POC's Publish behavior from the host side is
   NOT possible — the additive prop is the sanctioned minimal change).
3. Add the BlockNote deps to `package.json`, version 0.9.0, run
   `npm install`.
4. Delete `src/features/pages/EditorBar.tsx`; rewrite `PageView.tsx`
   edit mode as in state item 4 (title flow, crumbs, `renamePage`
   autosave, `discardPageIfEmpty` rule all stay as they are — look at
   git/zip history v0.8.2 for the pre-integration PageView and keep
   everything except the editor body/toolbar).
5. Add the CSS from state item 5 (edit-mode host layout + `.doc-body`
   render styles for BlockNote's external HTML).
6. `npx tsc --noEmit` must pass.

### Verification checklist (do all, in a real browser)

```bash
cd /home/z/my-project/loomy/web && npm install
npx vite --host 0.0.0.0 --port 3000 --strictPort   # background it
```

- Boot: console shows `[Loomy] v0.9.0`, no errors.
- Open `/w/dsa`, open a note page, click **Edit** → the fixed POC
  toolbar renders (Paragraph ▾, B I U, color, lists, alignment,
  table/image/link, ⋯, +, undo/redo, search, help, save chip,
  Publish), document seeded with the page content.
- Type → save chip flips to "Saving…" then "All changes saved" after
  ~400 ms.
- Insert each custom block via the + menu and the `/` slash menu:
  Callout, Collapsible, Tabs, Divider, Code block, Icon, Image,
  Table, Link — each works as in the POC.
- **Publish** → view mode; content renders identically (callouts tinted
  with icon, checklist with real checkboxes, collapsibles and tabs in
  static form, code blocks with header + Copy).
- Reload → content persisted (mock store → localStorage
  `loomy-demo-v1`).
- Deep-link reload on `/w/<wsId>/<pageId>` keeps URL ↔ view in sync.
- Empty new page → Publish discards it ("Empty page discarded" toast).

### Deliverable rules

- Ship the zip as
  `/home/z/my-project/download/loomy-web-v0.9.0-blocknote-editor.zip`
  (zip the `web/` folder from `/home/z/my-project/loomy/`, EXCLUDE
  `node_modules/` and `dist/`; expect ~67 files).
- Never modify anything under `src/loomy-editor/` except the
  sanctioned `onPublish` prop.
- Report file-by-file what you changed, mirroring
  `/home/z/my-project/download/loomy-v0.9.0-integration-report.md`.
- Reply in English. Deliverables only as versioned zips under
  `/home/z/my-project/download/`.
