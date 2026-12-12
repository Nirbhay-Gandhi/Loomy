/* ============================================================
   SideMenu.tsx — Loomy's custom side menu (drag handle + "+" button).

   Replaces BlockNote's default side menu (BlockNoteView sideMenu={false}
   + <SideMenuController sideMenu={<LoomySideMenu/>}>) so we can:

     • Bug 4 — the "+" button opens a small dropdown with "Add above" /
       "Add below" (inserts an empty paragraph before/after the hovered
       block) instead of the default "insert below + open slash menu".
     • Bug 4 / CSS — the drag handle and "+" stay clearly visible and
       aligned (see loomy-editor.css § side menu).
     • Bug 6 — the drag-handle menu's "Colors" item opens THE shared
       LoomyColorPicker (ColorPicker.tsx), block-level, same UI as the
       toolbar's color panel.

   Everything else (drag-to-reorder, delete, table headers) keeps the
   default BlockNote behaviour via the stock components.
   ============================================================ */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  DragHandleButton,
  DragHandleMenu,
  RemoveBlockItem,
  SideMenu,
  TableColumnHeaderItem,
  TableRowHeaderItem,
  useBlockNoteEditor,
  useComponentsContext,
  useExtensionState,
} from "@blocknote/react";
import { SideMenuExtension } from "@blocknote/core/extensions";
import { LoomyColorPicker } from "./ColorPicker";

/* ---------- the "Colors" item — shared picker, block-level ---------- */

function ColorsItem({ children }: { children?: ReactNode }) {
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor<any, any, any>();
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.block,
  });

  if (block === undefined) return null;
  const hasText = (block.props as any).textColor !== undefined;
  const hasBg = (block.props as any).backgroundColor !== undefined;
  if (!hasText && !hasBg) return null;

  return (
    <Components.Generic.Menu.Root position="right" sub portalElement={null}>
      <Components.Generic.Menu.Trigger sub>
        <Components.Generic.Menu.Item subTrigger className="bn-menu-item">
          {children}
        </Components.Generic.Menu.Item>
      </Components.Generic.Menu.Trigger>
      <Components.Generic.Menu.Dropdown sub className="bn-menu-dropdown">
        <div className="le-color-picker" style={{ padding: "8px" }}>
          <LoomyColorPicker
            textColor={
              hasText
                ? {
                    color: (block.props as any).textColor,
                    setColor: (color: string) =>
                      editor.updateBlock(block, { props: { textColor: color } } as any),
                  }
                : undefined
            }
            background={
              hasBg
                ? {
                    color: (block.props as any).backgroundColor,
                    setColor: (color: string) =>
                      editor.updateBlock(block, { props: { backgroundColor: color } } as any),
                  }
                : undefined
            }
          />
        </div>
      </Components.Generic.Menu.Dropdown>
    </Components.Generic.Menu.Root>
  );
}

/* ---------- the drag-handle menu (default items + our Colors item) ---------- */

function LoomyDragHandleMenu() {
  return (
    <DragHandleMenu>
      <RemoveBlockItem>Delete</RemoveBlockItem>
      <ColorsItem>Colors</ColorsItem>
      <TableRowHeaderItem>Toggle header row</TableRowHeaderItem>
      <TableColumnHeaderItem>Toggle header column</TableColumnHeaderItem>
    </DragHandleMenu>
  );
}

/* ---------- the "+" button with Add above / Add below (Bug 4) ---------- */

function LoomyAddButton() {
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor<any, any, any>();
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.block,
  });

  const [popup, setPopup] = useState<{ x: number; y: number } | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  // close on outside click / Escape
  useEffect(() => {
    if (!popup) return;
    const onDown = (e: MouseEvent) => {
      if (!popupRef.current?.contains(e.target as Node)) setPopup(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPopup(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [popup]);

  const openPopup = useCallback(
    (e: { currentTarget: Element; preventDefault(): void; stopPropagation(): void }) => {
      e.preventDefault();
      e.stopPropagation();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      setPopup({ x: r.right + 6, y: r.top });
    },
    [],
  );

  const addBlock = useCallback(
    (side: "before" | "after") => {
      if (block === undefined) return;
      setPopup(null);
      const inserted = editor.insertBlocks([{ type: "paragraph" }], block, side)[0];
      editor.setTextCursorPosition(inserted);
      editor.focus();
    },
    [block, editor],
  );

  if (block === undefined) return null;

  return (
    <>
      <Components.SideMenu.Button
        className="bn-button"
        label="Add block above or below"
        onClick={openPopup}
        icon={
          <span className="msr" onClick={openPopup} data-test="dragHandleAdd">
            add
          </span>
        }
      />
      {popup &&
        createPortal(
          <div
            ref={popupRef}
            className="le-add-pop"
            style={{ left: popup.x, top: popup.y }}
            contentEditable={false}
          >
            <button type="button" onClick={() => addBlock("before")}>
              <span className="msr">arrow_upward</span>
              Add above
            </button>
            <button type="button" onClick={() => addBlock("after")}>
              <span className="msr">arrow_downward</span>
              Add below
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

/* ---------- the composed side menu ---------- */

export function LoomySideMenu() {
  return (
    <SideMenu>
      <DragHandleButton dragHandleMenu={LoomyDragHandleMenu} />
      <LoomyAddButton />
    </SideMenu>
  );
}
