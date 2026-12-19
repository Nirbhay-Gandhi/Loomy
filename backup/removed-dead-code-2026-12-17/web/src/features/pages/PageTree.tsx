import { Search } from "lucide-react";
import { CreateMenu } from "./CreateMenu";
import { TreeItem } from "./TreeItem";
import { buildTree } from "./tree";
import { usePageTree } from "./queries";

/* The sidebar's page tree: header with Create menu, then the roots.
 * The tree data is one usePageTree query; nesting is built client-side
 * by buildTree (features/pages/tree.ts). */

export function PageTree({ wsId }: { wsId: string }) {
  const { data: pages, isLoading } = usePageTree(wsId);
  const roots = buildTree(pages ?? []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Pages
        </span>
        <CreateMenu wsId={wsId} />
      </div>

      <div className="px-1 pb-2">
        {isLoading && <p className="px-2 py-2 text-xs text-slate-400">Loading tree…</p>}
        {!isLoading && roots.length === 0 && (
          <p className="px-2 py-2 text-xs text-slate-400">
            No pages yet — use Create to add one.
          </p>
        )}
        {roots.map((node) => (
          <TreeItem key={node.page.id} node={node} wsId={wsId} />
        ))}
      </div>

      <div className="mt-auto border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400">
        <Search size={11} className="mr-1 inline" />
        Ctrl-K search (M4) · mocked API
      </div>
    </div>
  );
}
