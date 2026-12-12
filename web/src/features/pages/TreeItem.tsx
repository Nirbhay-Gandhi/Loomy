import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, Code2, FileText, Star } from "lucide-react";
import type { TreeNode } from "../../types";
import { useUiStore } from "../../stores/uiStore";

/* One row of the page tree — and, recursively, its whole subtree.
 * A component rendering ITSELF inside itself is how you render a tree. */

export function TreeItem({ node, wsId }: { node: TreeNode; wsId: string }) {
  const { page, children } = node;
  const navigate = useNavigate();
  const activePageId = useUiStore((s) => s.activePageId);
  const expanded = useUiStore((s) => s.expanded[page.id] ?? false);
  const openTab = useUiStore((s) => s.openTab);
  const toggleExpanded = useUiStore((s) => s.toggleExpanded);

  const hasChildren = children.length > 0;
  const isActive = activePageId === page.id;

  const open = () => {
    openTab(page); // registers the tab + makes it active (opens in the tab bar)
    navigate(`/w/${wsId}/p/${page.id}`);
  };

  return (
    <div>
      <div
        className={`group flex cursor-pointer items-center gap-1 rounded px-2 py-1.5 text-sm
                    ${isActive ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700 hover:bg-slate-100"}`}
        onClick={open}
      >
        <button
          className={`flex h-4 w-4 shrink-0 items-center justify-center text-slate-400
                      ${hasChildren ? "hover:text-slate-600" : "invisible"}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleExpanded(page.id);
          }}
        >
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {/* note pages get a file icon, app pages get a code icon */}
        {page.page_type === "note" ? (
          <FileText size={14} className="shrink-0 text-slate-400" />
        ) : (
          <Code2 size={14} className="shrink-0 text-violet-500" />
        )}

        <span className="truncate">{page.title}</span>
        {page.is_favorite && (
          <Star size={11} className="ml-auto shrink-0 fill-amber-400 text-amber-400" />
        )}
      </div>

      {expanded && hasChildren && (
        <div className="ml-4 border-l border-slate-200 pl-1">
          {children.map((child) => (
            <TreeItem key={child.page.id} node={child} wsId={wsId} />
          ))}
        </div>
      )}
    </div>
  );
}
