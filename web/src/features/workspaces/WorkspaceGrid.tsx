import { useState } from "react";
import { Plus } from "lucide-react";
import { Logo } from "../../components/Logo";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { useSession } from "../auth/useSession";
import { WorkspaceCard } from "./WorkspaceCard";
import { WorkspaceForm } from "./WorkspaceForm";
import { useWorkspaces } from "./queries";
import type { Workspace } from "../../types";

/* The Workspace tab (route "/"): groups of workspace cards + the create
 * button. This is the "home screen" of the app. */

export function WorkspaceGrid() {
  const { data: workspaces, isLoading, isError } = useWorkspaces();
  const { data: me } = useSession();
  const [formOpen, setFormOpen] = useState(false);

  const groups = new Map<string, Workspace[]>();
  for (const w of workspaces ?? []) {
    const key = w.group_name ?? "Ungrouped";
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }

  return (
    <div className="loomy-canvas min-h-screen bg-slate-50">
      <header className="mx-auto flex max-w-4xl items-center gap-2 px-6 pt-10">
        <Logo size={26} />
        <span className="text-base font-semibold text-slate-800">Loomy</span>
        <span className="text-sm text-slate-400">— weaving notes and apps together</span>
        <div className="ml-auto">
          <Button variant="primary" onClick={() => setFormOpen(true)}>
            <Plus size={15} /> New workspace
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        {me && (
          <p className="mb-6 text-sm text-slate-500">
            Welcome back, {me.display_name}. {workspaces?.length ?? 0} workspaces,{" "}
            mocked API mode.
          </p>
        )}

        {isLoading && <p className="text-sm text-slate-400">Loading workspaces…</p>}
        {isError && <p className="text-sm text-red-500">Could not load workspaces.</p>}

        {![isLoading, isError].includes(true) &&
          [...groups.entries()].map(([group, list]) => (
            <section key={group} className="mb-8">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {group}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((w) => (
                  <WorkspaceCard key={w.id} workspace={w} />
                ))}
              </div>
            </section>
          ))}

        {workspaces && workspaces.length === 0 && (
          <EmptyState
            icon={<Logo size={48} />}
            title="No workspaces yet"
            hint="Create your first workspace — name it, pick an icon, add a description."
          />
        )}
      </main>

      {formOpen && <WorkspaceForm onClose={() => setFormOpen(false)} />}
    </div>
  );
}
