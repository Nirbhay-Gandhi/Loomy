import type { LoomyEditorInstance } from "./schema";
import {
  BlockColorsItem,
  DragHandleMenu,
  RemoveBlockItem,
  TableColumnHeaderItem,
  TableRowHeaderItem,
  useBlockNoteEditor,
  useComponentsContext,
  useDictionary,
} from "@blocknote/react";

/* ==========================================================================
   LoomyDragHandleMenu — the drag handle's click dropdown (0.9.3)

   0.9.3 host bug report #1/#2: the side menu's separate "+" button is GONE.
   The drag handle keeps its position in the gutter, and the two insert
   actions live INSIDE its click dropdown instead:

     Delete · Colors · Toggle header row/column (tables) · Add above · Add below

   The stock items keep BlockNote's own labels/behaviour (rendered through
   the default DragHandleMenu shell); the two new items find the hovered
   block the same way the old "+" did — geometrically. The drag button is
   the ONLY button left in .bn-side-menu, and the side menu stays mounted
   (frozen) while this dropdown is open, so measuring from it is stable.
   ========================================================================== */

/**
 * Finds the block the side menu is parked next to: among all block DOM nodes
 * that vertically contain the drag button's centre, the one with the smallest
 * horizontal gap is the hovered block. (Public DOM + editor APIs only —
 * same approach the removed LoomyAddButton used, proven in 0.9.2.)
 */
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

/** The drag handle button inside the (still-mounted, frozen) side menu. */
function dragButton(editor: LoomyEditorInstance): HTMLElement | null {
  const root = editor.prosemirrorView?.dom as HTMLElement | null;
  const scope = root?.closest(".loomy-editor") ?? document;
  return scope.querySelector<HTMLElement>(".bn-side-menu .bn-button");
}

const msr = (name: string) => <span className="msr le-dhm-ico">{name}</span>;

/** One custom row of the drag-handle dropdown. */
function DragHandleAction({
  icon,
  label,
  onClick,
}: {
  icon: string;
  label: string;
  onClick: () => void;
}) {
  const components = useComponentsContext();
  if (!components) return null;
  return (
    <components.Generic.Menu.Item
      className="bn-menu-item le-dhm-item"
      onClick={onClick}
    >
      {msr(icon)}
      <span className="le-dhm-label">{label}</span>
    </components.Generic.Menu.Item>
  );
}

/** "Add block above / below" — inserts an empty paragraph beside the hovered
 *  block and puts the caret in it (type "/" there for the full insert menu). */
function AddBlockItem({ pos }: { pos: "before" | "after" }) {
  const editor = useBlockNoteEditor() as LoomyEditorInstance;
  const add = () => {
    const btn = dragButton(editor);
    if (!btn) return;
    const id = hoveredBlockId(editor, btn);
    if (!id) return;
    const block = editor.getBlock(id);
    if (block) {
      const nb = editor.insertBlocks([{ type: "paragraph" }], block, pos)[0];
      editor.setTextCursorPosition(nb, "end");
      editor.focus();
    }
  };
  return pos === "before" ? (
    <DragHandleAction icon="arrow_upward" label="Add block above" onClick={add} />
  ) : (
    <DragHandleAction icon="arrow_downward" label="Add block below" onClick={add} />
  );
}

/**
 * The full dropdown, handed to DragHandleButton via `dragHandleMenu`:
 * BlockNote's default items first (native labels), then the two inserts.
 * Table header items render nothing outside tables (BN's own behaviour).
 */
export function LoomyDragHandleMenu() {
  const dict = useDictionary() as Record<string, any>;
  const dh = dict?.drag_handle ?? {};
  const label = (k: string, fallback: string) =>
    typeof dh[k] === "string" ? dh[k] : fallback;
  return (
    <DragHandleMenu>
      <RemoveBlockItem>
        {label("delete_menuitem", "Delete block")}
      </RemoveBlockItem>
      <BlockColorsItem>
        {label("colors_menuitem", "Colors")}
      </BlockColorsItem>
      <TableRowHeaderItem>
        {label("header_row_menuitem", "Toggle header row")}
      </TableRowHeaderItem>
      <TableColumnHeaderItem>
        {label("header_column_menuitem", "Toggle header column")}
      </TableColumnHeaderItem>
      <AddBlockItem pos="before" />
      <AddBlockItem pos="after" />
    </DragHandleMenu>
  );
}
