import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { useCreateWorkspace } from "./queries";

/* The add-workspace form from prototype v0.4: name, icon, description.
 * Controlled inputs: form state lives in React (useState), submit calls
 * the createWorkspace hook, which mutates the cache when done. */

const ICONS = ["🧩", "⚙️", "📄", "💼", "🧠", "📚", "🎯", "🚀", "🔍", "🗂️", "💡", "🛠️"];

export function WorkspaceForm({ onClose }: { onClose: () => void }) {
  const create = useCreateWorkspace();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(ICONS[0]);
  const [group, setGroup] = useState("");
  const [description, setDescription] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    create.mutate(
      {
        name: name.trim(),
        icon,
        group_name: group.trim() || null,
        description: description.trim() || null,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal title="New workspace" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Name
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. System Design"
            className="rounded border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </label>

        <div className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Icon
          <div className="flex flex-wrap gap-1">
            {ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIcon(i)}
                className={`rounded p-1.5 text-lg leading-none transition-colors
                  ${i === icon ? "bg-blue-100 ring-1 ring-blue-400" : "hover:bg-slate-100"}`}
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
            Group (optional)
            <input
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              placeholder="Study, Career…"
              className="rounded border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
            Description
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What lives here?"
              className="rounded border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!name.trim() || create.isPending}
          >
            {create.isPending ? "Creating…" : "Create workspace"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
