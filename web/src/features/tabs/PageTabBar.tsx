import { useNavigate } from "react-router-dom";
import { Code2, FileText, X } from "lucide-react";
import { useTabs } from "./useTabs";

/* The VS Code-style tab bar from prototype v0.4: every open page is a
 * tab, the active one is clearly marked, the close X is ALWAYS allocated
 * space (no resizing on hover — it only fades in), and switching
 * workspaces clears the strip (WorkspaceLayout calls clearTabs). */

export function PageTabBar({ wsId }: { wsId: string }) {
  const { tabs, activePageId, activateTab, closeTab } = useTabs();
  const navigate = useNavigate();

  if (tabs.length === 0) return null;

  const close = (pageId: string) => {
    const wasActive = pageId === activePageId;
    const idx = tabs.findIndex((t) => t.pageId === pageId);
    closeTab(pageId);
    if (wasActive) {
      const neighbour = tabs.filter((t) => t.pageId !== pageId)[
        Math.min(idx, tabs.length - 2)
      ];
      navigate(neighbour ? `/w/${wsId}/p/${neighbour.pageId}` : `/w/${wsId}`);
    }
  };

  return (
    <div className="slim-scroll flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-slate-200 bg-white">
      {tabs.map((tab) => {
        const active = tab.pageId === activePageId;
        return (
          <div
            key={tab.pageId}
            onClick={() => {
              activateTab(tab.pageId);
              navigate(`/w/${wsId}/p/${tab.pageId}`);
            }}
            className={`group flex min-w-32 max-w-52 shrink-0 cursor-pointer items-center gap-1.5
                        border-r border-slate-200 px-3 text-sm
                        ${active
                          ? "border-t-2 border-t-blue-600 bg-slate-50 font-medium text-slate-800"
                          : "border-t-2 border-t-transparent text-slate-500 hover:bg-slate-50"}`}
            title={tab.title}
          >
            {tab.pageType === "note" ? (
              <FileText size={13} className="shrink-0 text-slate-400" />
            ) : (
              <Code2 size={13} className="shrink-0 text-violet-500" />
            )}
            <span className="truncate">{tab.title}</span>

            {/* close button: space is reserved, visibility toggles on hover */}
            <button
              className="ml-1 flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400
                         opacity-0 transition-opacity hover:bg-slate-200 hover:text-slate-600
                         group-hover:opacity-100"
              onClick={(e) => {
                e.stopPropagation();
                close(tab.pageId);
              }}
              aria-label={`Close ${tab.title}`}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
