import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Modal } from "../../components/ui/Modal";

/* Stub for M4: Ctrl-K opens the command palette. It will hit
 * GET /api/v1/search (Postgres full-text search). For now it proves the
 * global keyboard shortcut and modal pattern work from any workspace. */

export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;
  return (
    <Modal title="Search" onClose={() => setOpen(false)}>
      <div className="flex items-center gap-2 rounded border border-slate-300 px-3 py-2 text-sm text-slate-400">
        <Search size={15} />
        Global search ships in M4 (Postgres FTS)…
      </div>
    </Modal>
  );
}
