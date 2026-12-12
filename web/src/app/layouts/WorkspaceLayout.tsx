import { useEffect, useRef } from "react";
import { Link, Outlet, useParams } from "react-router-dom";
import { ChevronsUpDown } from "lucide-react";
import { Logo } from "../../components/Logo";
import { ResizableSidebar } from "../../components/layout/ResizableSidebar";
import { Dropdown, DropdownItem } from "../../components/ui/Dropdown";
import { PageTabBar } from "../../features/tabs/PageTabBar";
import { PageTree } from "../../features/pages/PageTree";
import { SignInButton } from "../../features/auth/SignInButton";
import { CommandPalette } from "../../features/search/CommandPalette";
import { useWorkspaces } from "../../features/workspaces/queries";
import { useUiStore } from "../../stores/uiStore";

/* The workspace screen: top bar (logo + switcher + sign-in), left sidebar
 * (workspace switcher + page tree), the page tab bar, then the content area
 * rendering the routed page. Switching workspaces clears the open tabs. */

export function WorkspaceLayout() {
  const { wsId } = useParams() as { wsId: string };
  const clearTabs = useUiStore((s) => s.clearTabs);
  const { data: workspaces, isLoading } = useWorkspaces();
  const current = workspaces?.find((w) => w.id === wsId);

  // Workspace switched -> old tabs must not survive (prototype v0.4)
  const prevWs = useRef<string | null>(null);
  useEffect(() => {
    if (prevWs.current !== null && prevWs.current !== wsId) clearTabs();
    prevWs.current = wsId;
  }, [wsId, clearTabs]);

  return (
    <div className="flex h-screen flex-col bg-slate-50">
      {/* ── top bar ─────────────────────────────────────────────── */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <Link to="/" className="flex items-center gap-2">
          <Logo size={22} />
          <span className="text-sm font-semibold text-slate-800">Loomy</span>
        </Link>
        <div className="h-5 w-px bg-slate-200" />
        <Dropdown
          trigger={
            <button className="flex items-center gap-1.5 rounded px-2 py-1 text-sm text-slate-700 hover:bg-slate-100">
              <span>{current?.icon ?? "📁"}</span>
              <span className="max-w-44 truncate font-medium">
                {isLoading || !current ? "…" : current.name}
              </span>
              <ChevronsUpDown size={14} className="text-slate-400" />
            </button>
          }
        >
          {(workspaces ?? []).map((w) => (
            <DropdownItem key={w.id}>
              <Link to={`/w/${w.id}`} className="flex w-full items-center gap-2">
                <span>{w.icon}</span>
                <span className="truncate">{w.name}</span>
                {w.id === wsId && <span className="ml-auto text-xs text-blue-600">current</span>}
              </Link>
            </DropdownItem>
          ))}
        </Dropdown>
        <div className="ml-auto">
          <SignInButton />
        </div>
      </header>

      {/* ── body: sidebar | (tabs + content) ────────────────────── */}
      <div className="flex min-h-0 flex-1">
        <ResizableSidebar>
          <PageTree wsId={wsId} />
        </ResizableSidebar>

        <div className="flex min-w-0 flex-1 flex-col">
          <PageTabBar wsId={wsId} />
          <main className="min-h-0 flex-1 overflow-y-auto">
            <Outlet />
          </main>
        </div>
      </div>

      <CommandPalette />
    </div>
  );
}
