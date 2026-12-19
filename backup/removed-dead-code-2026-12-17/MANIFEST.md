# Backup — dead code removed 2026-12-17

This folder is a **verbatim backup** of source files that were unreachable from the
running application entry (`web/src/main.tsx`) and were removed during the
"remove dead code / fix build" cleanup.

No runtime behavior was changed. The active mock backend was **not** touched:

- `web/src/lib/mockData.ts`
- `web/src/lib/mockApi.ts`
- `web/src/lib/persist.ts`
- `web/src/lib/queryClient.ts`
- `web/src/lib/toast.ts`
- `web/src/lib/pageTemplates.ts`

`web/src/vite-env.d.ts` was also kept (ambient `__APP_VERSION__` declaration used by
`main.tsx`; it is not an import, so a static import graph cannot see it).

## Why these files were removed

A dependency graph was built starting at `web/src/main.tsx`, following every static
`import` / `export ... from` / CSS `@import`. The files below were not reachable from
that entry. `npx tsc --noEmit` before removal reported 44 errors, **all** in these
files (missing `lucide-react`, missing `Page`/`PageContent`/`User`/`MicroApp` types,
and shape mismatches in the parallel `lib/api.ts` layer). Removing the files makes
the remaining app compile cleanly with no behavior change.

`lib/api.ts` + `lib/mock/db.ts` were an unused *parallel* API/fixture layer, not the
mock database the running app uses. The running app's mock API (`lib/mockApi.ts` over
`lib/mockData.ts`, persisted by `lib/persist.ts`) was left exactly as-is.

## Removed files (32)

### Parallel UI layer (Tailwind + lucide-react, never mounted)

- `web/src/components/layout/GlobalSearch.tsx` (empty file)
- `web/src/components/layout/TreeFilterPanel.tsx` (empty file)
- `web/src/components/layout/treeFilter.ts` (empty file)
- `web/src/components/ui/Button.tsx`
- `web/src/components/ui/Dropdown.tsx`
- `web/src/components/ui/EmptyState.tsx`
- `web/src/components/ui/Modal.tsx`
- `web/src/features/auth/SignInButton.tsx`
- `web/src/features/auth/useSession.ts`
- `web/src/features/pages/CreateMenu.tsx`
- `web/src/features/pages/PageTree.tsx`
- `web/src/features/pages/TreeItem.tsx`
- `web/src/features/pages/tree.ts`
- `web/src/features/search/CommandPalette.tsx`
- `web/src/features/tabs/PageTabBar.tsx`
- `web/src/features/tabs/useTabs.ts`
- `web/src/features/workspaces/WorkspaceForm.tsx`
- `web/src/features/workspaces/WorkspaceGrid.tsx`
- `web/src/stores/uiStore.ts`
- `web/src/styles/index.css` (Tailwind v4 entry; never imported)

### Legacy editor / embed layer (superseded)

- `web/src/features/editor/NoteEditor.tsx`
- `web/src/features/editor/queries.ts`
- `web/src/features/editor/useAutosave.ts`
- `web/src/features/embed/EmbedView.tsx`
- `web/src/features/embed/queries.ts`
- `web/src/features/pages/EditorBar.tsx` (retired contenteditable toolbar)

### Unused parallel API layer

- `web/src/lib/api.ts`
- `web/src/lib/mock/db.ts`

### Unused editor side-menu variants (superseded by BlockNote defaults)

- `web/src/loomy-editor/ColorPicker.tsx`
- `web/src/loomy-editor/LoomyAddButton.tsx`
- `web/src/loomy-editor/SideMenu.tsx`
- `web/src/loomy-editor/blocks/codeblock.tsx`

## Restore

Copy any file from this folder back to the same path under `web/src/`, e.g.:

```powershell
Copy-Item "backup\removed-dead-code-2026-12-17\web\src\features\workspaces\WorkspaceGrid.tsx" `
          "web\src\features\workspaces\WorkspaceGrid.tsx"
```

Note: the restored files will reintroduce the original TypeScript errors unless their
missing types/dependencies are also restored or fixed.
