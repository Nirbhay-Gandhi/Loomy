import { useEffect, useState, type ChangeEvent } from "react";
import { useUiStore } from "../../stores/uiStore";
import { useAutosave } from "./useAutosave";
import { usePageContent } from "./queries";
import { useUpdatePage } from "../pages/queries";
import type { Page } from "../../types";

/* The note editor: editable title (rename on blur) + markdown textarea
 * with debounced autosave and a save-status chip. The live preview pane
 * (react-markdown) lands in M2 — the storage contract does not change.
 *
 * Local state pattern: text === null means "not loaded from server yet";
 * an empty string is valid content. This is why clearing the editor does
 * NOT re-seed the saved body. */

export function NoteEditor({ page }: { page: Page }) {
  const { data: content, isLoading } = usePageContent(page.id);

  const [text, setText] = useState<string | null>(null); // null = loading
  const [title, setTitle] = useState(page.title);

  useEffect(() => {
    if (content !== undefined && text === null) {
      setText(content.md_content);
      setTitle(page.title);
    }
  }, [content, text, page.title]);

  const status = useAutosave(page.id, text ?? "", text !== null);
  const rename = useUpdatePage(page.workspace_id);
  const renameTab = useUiStore((s) => s.renameTab);

  const onTitleBlur = () => {
    const next = title.trim();
    if (!next || next === page.title) {
      setTitle(page.title);
      return;
    }
    rename.mutate(
      { pageId: page.id, patch: { title: next } },
      { onSuccess: () => renameTab(page.id, next) },
    );
  };

  if (isLoading || text === null)
    return <p className="p-6 text-sm text-slate-400">Loading content…</p>;

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-6 py-5">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={onTitleBlur}
        className="w-full border-b border-transparent pb-2 text-2xl font-semibold text-slate-800
                   outline-none hover:border-slate-200 focus:border-blue-400"
        placeholder="Untitled page"
      />

      <div className="flex items-center gap-2 py-2 text-xs text-slate-400">
        <span>Markdown · autosave on</span>
        <span
          className={`ml-auto rounded-full px-2 py-0.5 font-medium
            ${status === "saved" ? "bg-emerald-50 text-emerald-600"
              : status === "saving" ? "bg-blue-50 text-blue-600"
              : "bg-amber-50 text-amber-600"}`}
        >
          {status === "saved" ? "Saved" : status === "saving" ? "Saving…" : "Unsaved changes"}
        </span>
      </div>

      <textarea
        value={text}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)}
        spellCheck={false}
        className="min-h-0 w-full flex-1 resize-none rounded-md border border-slate-200 bg-white
                   p-4 font-mono text-sm leading-6 text-slate-800 outline-none focus:border-blue-400"
        placeholder="Start typing — autosave is on…"
      />
    </div>
  );
}
