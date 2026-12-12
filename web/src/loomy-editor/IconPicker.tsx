import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BlockNoteEditor } from "@blocknote/core";
import { LOOMY_ICONS } from "./icons";

/**
 * Floating "Add icon" picker (replaces BlockNote's emoji picker entry).
 *
 * Rendered in a portal at document.body, positioned next to the caret (or
 * whatever anchor the toolbar passes). Picks insert a `le-icon` inline
 * content node at the current selection — see blocks/icon.tsx.
 */

export interface IconPickerProps {
  editor: BlockNoteEditor<any, any, any>;
  /** Anchor point in viewport coordinates; panel opens below it. */
  x: number;
  y: number;
  onClose: () => void;
}

export function IconPicker({ editor, x, y, onClose }: IconPickerProps) {
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const qRef = useRef<HTMLInputElement>(null);

  const icons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LOOMY_ICONS;
    return LOOMY_ICONS.filter((i) => i.name.toLowerCase().includes(q));
  }, [query]);

  // Keep the caret/selection in the editor while the picker has focus —
  // BlockNote keeps the last selection, and insertInlineContent uses it.
  useEffect(() => {
    qRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const pick = (name: string) => {
    editor.focus();
    editor.insertInlineContent(
      [{ type: "le-icon", props: { name } } as any],
      { updateSelection: true },
    );
    onClose();
  };

  // Clamp so the panel never leaves the viewport.
  const W = 348;
  const left = Math.max(8, Math.min(x - W / 2, window.innerWidth - W - 8));
  const top = Math.min(y, window.innerHeight - 330);
  const finalTop = Math.max(8, top);

  return createPortal(
    <div
      className="le-iconpicker"
      ref={ref}
      style={{ left, top: finalTop, width: W }}
      contentEditable={false}
    >
      <div className="le-iconpicker-search">
        <span className="msr">search</span>
        <input
          ref={qRef}
          value={query}
          placeholder="Search icons…"
          spellCheck={false}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && icons.length > 0) {
              e.preventDefault();
              pick(icons[0].name);
            }
          }}
        />
      </div>
      {icons.length === 0 ? (
        <div className="le-iconpicker-empty">No icons match "{query}"</div>
      ) : (
        <div className="le-iconpicker-grid">
          {icons.map((i) => (
            <button
              key={i.name}
              type="button"
              title={i.name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i.name)}
            >
              <img src={i.dataUrl} alt={i.name} draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
