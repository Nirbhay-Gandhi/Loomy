import { ExternalLink, ShieldCheck } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { useEmbed } from "./queries";
import type { Page } from "../../types";

/* The app page: today a placeholder that shows WHICH registered
 * micro-app it points at. In M3 this becomes the sandboxed iframe with
 * the exact attribute contract from design doc Section 4.5 — separate
 * origin, explicit sandbox list, no main-app credentials. */

export function EmbedView({ page }: { page: Page }) {
  const { data: app, isLoading } = useEmbed(page.id);

  if (isLoading) return <p className="p-6 text-sm text-slate-400">Loading app…</p>;

  if (!app)
    return (
      <EmptyState
        icon={<ShieldCheck size={40} />}
        title="No micro-app registered for this page"
        hint="Register a micro-app in the registry (M3), then point this page at it."
      />
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-6 py-3 text-sm">
        <span className="font-medium text-slate-700">{app.name}</span>
        {app.description && (
          <span className="hidden truncate text-xs text-slate-400 md:inline">
            {app.description}
          </span>
        )}
        <a
          href={app.entry_url}
          target="_blank"
          rel="noreferrer noopener"
          className="ml-auto flex items-center gap-1 text-xs text-blue-600 hover:underline"
        >
          {app.entry_url.replace("https://", "")} <ExternalLink size={11} />
        </a>
      </div>

      <div className="loomy-canvas flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50">
        <div className="flex h-40 w-72 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white/70 text-sm text-slate-400">
          Sandboxed iframe lands in M3
        </div>
        <p className="max-w-md px-4 text-center text-xs text-slate-400">
          <ShieldCheck size={12} className="mr-1 inline" />
          It will render from {app.entry_url} — its own origin, its own storage,
          no access to your session or notes.
        </p>
      </div>
    </div>
  );
}
