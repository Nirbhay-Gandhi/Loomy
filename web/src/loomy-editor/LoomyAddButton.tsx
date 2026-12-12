import { useCallback, useEffect, useRef, useState } from "react";
import { useComponentsContext } from "@blocknote/react";
import type { LoomyEditorInstance } from "./schema";

/* ==========================================================================
   LoomyAddButton — the side menu's "+" (0.9.2, host bug report #4)

   BlockNote's default "+" button opens the /-menu on the hovered block. The
   host asked for two explicit actions instead: insert an empty block ABOVE
   or BELOW the element the menu is next to. Clicking our "+" opens a tiny
   popover with those two actions (typing "/" in the new block still opens
   the full insert menu).

   The hovered block is found geometrically: the side menu floats at the
   hovered block's left edge, so among all block DOM nodes that vertically
   contain the button's centre, the one with the smallest horizontal gap is
   the hovered block. This needs no BlockNote-internal plugin APIs — only
   the public editor instance and the DOM.
   ========================================================================== */

function hoveredBlockId(
  editor: LoomyEditorInstance,
  btn: HTMLElement,
): string | undefined {
  const root = editor.prosemirrorView?.dom as HTMLElement | null;
  if (!root) return undefined;
  const r = btn.getBoundingClientRect();
  const cy = r.top + r.height / 2;
  const candidates: { id: string; gap: number; area: number }[] = [];
  root.querySelectorAll<HTMLElement>(".bn-block-outer[data-id]").forEach((el) => {
    const b = el.getBoundingClientRect();
    if (cy < b.top - 6 || cy > b.bottom + 6) return; // not on this line
    const gap = b.left - r.right; // block must sit right of the menu
    if (gap < -4) return;
    candidates.push({ id: el.dataset.id as string, gap, area: b.width * b.height });
  });
  /* smallest gap wins; on a tie (a parent wrapping the hovered child) the
     NARROWER rect is the more specific block */
  candidates.sort((a, b) => a.gap - b.gap || a.area - b.area);
  return candidates[0]?.id;
}

const msr = (name: string) => <span className="msr">{name}</span>;

export function LoomyAddButton({ editor }: { editor: LoomyEditorInstance }) {
  const components = useComponentsContext();
  const btnRef = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const close = useCallback(() => setMenu(null), []);

  /* close on outside press / Escape; FOLLOW the button on scroll */
  const followButton = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r || r.bottom < 0 || r.top > window.innerHeight) {
      setMenu(null);
      return;
    }
    const x = Math.min(r.left - 4, window.innerWidth - 216);
    const y = Math.min(r.bottom + 6, window.innerHeight - 130);
    setMenu((m) => (m ? { x, y } : m));
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!btnRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("scroll", followButton, true);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", followButton, true);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu, close, followButton]);

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    /* BELOW the button, aligned with its left edge — BlockNote keeps the
       side menu open only while the pointer stays near the hovered block's
       left gutter, so the popover must sit directly under the "+" (opening
       it to the right would drag the pointer out of the gutter and BN would
       hide the whole menu mid-interaction). */
    const x = Math.min(r.left - 4, window.innerWidth - 216);
    const y = Math.min(r.bottom + 6, window.innerHeight - 130);
    setMenu(menu ? null : { x, y });
  };

  const insert = (pos: "before" | "after") => {
    const btn = btnRef.current?.querySelector("button");
    if (!btn) return;
    const id = hoveredBlockId(editor, btn as HTMLElement);
    if (!id) {
      close();
      return;
    }
    const block = editor.getBlock(id);
    if (block) {
      const nb = editor.insertBlocks([{ type: "paragraph" }], block, pos)[0];
      editor.setTextCursorPosition(nb, "end");
      editor.focus();
    }
    close();
  };

  const button = components ? (
    <components.SideMenu.Button
      className="bn-button le-add-trigger"
      label="Insert a block above or below"
      icon={msr("add")}
      onClick={openMenu}
    />
  ) : null;

  return (
    <div className="le-add-wrap" ref={btnRef} contentEditable={false}>
      {button}
      {menu && (
        <div
          className="le-addmenu"
          style={{ left: menu.x, top: menu.y }}
          contentEditable={false}
        >
          <button
            type="button"
            className="le-dd-item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert("before")}
          >
            {msr("arrow_upward")}
            <span>Add block above</span>
          </button>
          <button
            type="button"
            className="le-dd-item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert("after")}
          >
            {msr("arrow_downward")}
            <span>Add block below</span>
          </button>
          <span className="le-addmenu-hint">
            Type <b>/</b> in the new block to pick a block type
          </span>
        </div>
      )}
    </div>
  );
}
