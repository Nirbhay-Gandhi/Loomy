import { useCallback, useEffect, useRef, useState } from "react";
import { filterSuggestionItems } from "@blocknote/core";
import { insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import {
  SuggestionMenuController,
  getDefaultReactSlashMenuItems,
  SideMenuController,
  SideMenu,
  DragHandleButton,
} from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
// BlockNote's own styles (mantine UI variant) — required chrome for the
// editor content, menus, drag handles, table handles, link toolbar…
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { Toolbar, makeTableBlock } from "./Toolbar";
import { LoomyAddButton } from "./LoomyAddButton";
import { IconPicker } from "./IconPicker";
import { loomySchema } from "./schema";
import type { LoomyEditorInstance } from "./schema";
import "./loomy-editor.css";

export interface LoomyEditorProps {
  /** Seed document — Loomy's saved page HTML. Parsed once, on mount. */
  initialHtml?: string;
  /**
   * Fired on every edit with the exported HTML of the whole document —
   * the exact string Loomy would autosave. `info.markdown` carries the
   * Markdown export (and `info.json` the raw block JSON, used by the POC
   * debug drawer; safe to ignore).
   */
  onChange?: (html: string, info: { markdown: string; json?: string }) => void;
  readOnly?: boolean;
  /**
   * INTEGRATION ADDITION (0.9.0, additive only): the host app's Publish
   * semantics (exit edit mode). When NOT provided, the component keeps
   * the original POC demo behavior — a "Published" toast — so the
   * standalone POC still behaves exactly as before.
   */
  onPublish?: () => void;
  /**
   * INTEGRATION ADDITION (0.9.1, additive only): the host app's Cancel
   * semantics (discard the changes of this edit session). Renders a
   * Cancel button beside Publish when provided; absent → no button, so
   * the standalone POC still behaves exactly as before.
   */
  onCancel?: () => void;
}

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

export function LoomyEditor(props: LoomyEditorProps) {
  const { initialHtml, onChange, readOnly, onPublish: onPublishProp, onCancel } = props;

  const editor = useCreateBlockNote({
    schema: loomySchema,
    // POC: uploads become data URLs (no backend), like the official
    // file-uploading example minus the server.
    uploadFile: async (file) => await fileToDataUrl(file),
  });

  // POC-only debug hook — lets the acceptance checklist drive the editor
  // from the browser console (`__loomyPocEditor`). Compiled out of any
  // production build via import.meta.env.DEV.
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as any).__loomyPocEditor = editor;
    }
  }, [editor]);

  // ---- seed once on mount, via the REAL HTML path --------------------------
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current || !initialHtml) return;
    seededRef.current = true;
    void (async () => {
      const blocks = await editor.tryParseHTMLToBlocks(initialHtml);
      editor.replaceBlocks(editor.document, blocks);
    })();
    // Deliberately runs once per mount — see POC notes in the README.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- autosave chip (demo of Loomy's debounce + chip flow) ----------------
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // ---- publish toast (demo-only fallback, kept for standalone use) --------
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const demoPublish = () => {
    clearTimeout(toastTimer.current);
    setToast("Published");
    toastTimer.current = setTimeout(() => setToast(null), 2000);
  };
  const onPublish = onPublishProp ?? demoPublish;

  // ---- floating "Add icon" picker (replaces the default emoji picker) ------
  // Opened from the toolbar's + menu AND from the slash menu's Icon item.
  const [iconPicker, setIconPicker] = useState<{ x: number; y: number } | null>(null);
  const openIconPicker = useCallback(() => {
    let x = window.innerWidth / 2;
    let y = Math.max(120, window.innerHeight / 3);
    try {
      const view = editor.prosemirrorView;
      const coords = view.coordsAtPos(view.state.selection.from);
      x = coords.left;
      y = coords.bottom + 8;
    } catch {
      // fall back to viewport center if coords are unavailable
    }
    setIconPicker({ x, y });
  }, [editor]);

  // ---- emit on every change -------------------------------------------------
  const emit = useCallback(async () => {
    setSaveState("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSaveState("saved"), 400);

    const html = await editor.blocksToHTMLLossy(editor.document);
    // 0.9.2: a Markdown converter gap (e.g. after swapping the codeBlock
    // spec) must never kill the HTML autosave — try/catch keeps the pinned
    // (html, { markdown }) contract firing on every edit.
    let markdown = "";
    try {
      markdown = await editor.blocksToMarkdownLossy(editor.document);
    } catch {
      markdown = "";
    }
    onChange?.(html, {
      markdown,
      // Extra (optional) field, used only by the POC debug drawer. The pinned
      // contract is `(html, { markdown })` — this stays assignable to it.
      json: JSON.stringify(editor.document, null, 2),
    });
  }, [editor, onChange]);

  const handleChange = useCallback(() => {
    void emit();
  }, [emit]);

  // ---- 0.9.2: our side menu (memoized FC identity!) -------------------------
  // The FC handed to SideMenuController MUST be stable: an inline arrow would
  // be a NEW component type on every render, unmounting the whole side menu
  // (and LoomyAddButton's popover state) on every autosave/state tick.
  const renderSideMenu = useCallback(
    (props: any) => (
      <SideMenu {...props}>
        <LoomyAddButton editor={editor} />
        <DragHandleButton {...props} />
      </SideMenu>
    ),
    [editor],
  );

  // ---- 0.9.2: smooth toggle-list animation (host-requested) ----------------
  // BlockNote's toggle frame flips aria-expanded instantly and hides its
  // .bn-block-group with a plain display:none rule; the Collapsible block
  // animates 320 ms with the Web Animations API. This gives toggles the same
  // motion, without touching BlockNote internals:
  //  • OPENING — BN's own click handler runs untouched; on the next animation
  //    frame the (now rendered) group animates its height 0 → H.
  //  • CLOSING — intercepted in the CAPTURE phase (before BN's handler): the
  //    group animates H → 0 first, THEN a synthetic click lets BN flip its
  //    state, so aria-expanded + the per-block localStorage flag stay exactly
  //    what BlockNote expects.
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (readOnly) return;
    const root = rootRef.current;
    if (!root) return;

    const MS = 320;
    const EASE = "cubic-bezier(.33, 0, .2, 1)";
    const animating = new WeakSet<Element>();
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let redispatching = false;

    const frameOf = (t: EventTarget | null) => {
      const btn = (t as HTMLElement | null)?.closest?.(".bn-toggle-button") as HTMLElement | null;
      if (!btn) return null;
      const frame = btn.closest(".bn-toggle-frame") as HTMLElement | null;
      const group = frame?.querySelector<HTMLElement>(":scope > .bn-toggle-slot > .bn-block-group") ?? null;
      return group ? { btn, group } : null;
    };

    const onCapture = (e: Event) => {
      if (redispatching || reduce) return;
      const hit = frameOf(e.target);
      if (!hit || animating.has(hit.btn)) return;
      if (hit.btn.getAttribute("aria-expanded") !== "true") return; // opening — BN handles it
      const h = hit.group.getBoundingClientRect().height;
      if (h < 2 || typeof hit.group.animate !== "function") return;

      // closing: animate ourselves, then let BlockNote flip its state
      e.preventDefault();
      e.stopImmediatePropagation();
      animating.add(hit.btn);
      hit.group.style.overflow = "hidden";
      const anim = hit.group.animate(
        [{ height: `${Math.round(h)}px` }, { height: "1px" }],
        { duration: MS, easing: EASE },
      );
      const chev = hit.btn.animate(
        [{ transform: "rotate(90deg)" }, { transform: "rotate(0deg)" }],
        { duration: MS, easing: EASE },
      );
      const finish = () => {
        hit.group.style.overflow = "";
        animating.delete(hit.btn);
        redispatching = true;
        try { hit.btn.click(); } finally { redispatching = false; }
      };
      anim.onfinish = finish;
      anim.oncancel = () => {
        chev.cancel();
        hit.group.style.overflow = "";
        animating.delete(hit.btn);
      };
    };

    const onBubble = (e: Event) => {
      if (redispatching || reduce) return;
      const hit = frameOf(e.target);
      if (!hit || animating.has(hit.btn)) return;
      if (hit.btn.getAttribute("aria-expanded") !== "true") return; // still closed
      if (typeof hit.group.animate !== "function") return;
      requestAnimationFrame(() => {
        if (hit.btn.getAttribute("aria-expanded") !== "true") return;
        const h = hit.group.getBoundingClientRect().height;
        if (h < 2) return;
        animating.add(hit.btn);
        hit.group.style.overflow = "hidden";
        const anim = hit.group.animate(
          [{ height: "1px" }, { height: `${Math.round(h)}px` }],
          { duration: MS, easing: EASE },
        );
        anim.onfinish = () => {
          hit.group.style.overflow = "";
          animating.delete(hit.btn);
        };
        anim.oncancel = () => {
          hit.group.style.overflow = "";
          animating.delete(hit.btn);
        };
      });
    };

    root.addEventListener("click", onCapture, true);
    root.addEventListener("click", onBubble, false);
    return () => {
      root.removeEventListener("click", onCapture, true);
      root.removeEventListener("click", onBubble, false);
    };
  }, [readOnly]);

  return (
    <div className={`loomy-editor${readOnly ? " le-readonly" : ""}`} ref={rootRef}>
      <Toolbar
        editor={editor}
        saveState={saveState}
        readOnly={readOnly}
        onPublish={onPublish}
        onCancel={onCancel}
        onOpenIconPicker={openIconPicker}
      />

      <div className="le-content">
        <BlockNoteView
          editor={editor}
          // Loomy's signature: NO floating formatting toolbar — the fixed top
          // toolbar above does it all.
          formattingToolbar={false}
          editable={!readOnly}
          theme="light"
          onChange={handleChange}
          // 0.9.2: the side menu is ours (LoomyAddButton + the default drag
          // handle) — see the SideMenuController below.
          sideMenu={false}
          // Everything else stays at its default (file panel, table handles,
          // link toolbar); the slash menu is swapped for our extended one.
          slashMenu={false}
        >
          {/* 0.9.2: /table and the toolbar's Table button insert the SAME
              2×3 empty table (BN's default item is filtered out below). */}
          <SuggestionMenuController
            triggerCharacter="/"
            getItems={async (query) => {
              // The default menu, minus the emoji picker (replaced by
              // "Icon" below — inserted INTO the Media group so the menu
              // keeps a single contiguous Media section) and minus BN's
              // default Table item (replaced by the unified one).
              const defaults = getDefaultReactSlashMenuItems(editor) as any[];
              const tableIdx = defaults.findIndex((i) => i.key === "table");
              const items = defaults.filter(
                (item) => item.key !== "emoji" && item.key !== "table",
              );
              const iconItem = insertIconItem(openIconPicker);
              const mediaIdx = items.findIndex((i) => i.group === "Media");
              if (mediaIdx === -1) items.push(iconItem);
              else items.splice(mediaIdx + 1, 0, iconItem);
              const tableItem = insertTableItem(editor);
              if (tableIdx === -1) items.push(tableItem);
              else items.splice(Math.min(tableIdx, items.length), 0, tableItem);
              items.push(
                insertCalloutItem(editor),
                insertCollapsibleItem(editor),
                insertTabsItem(editor),
              );
              return filterSuggestionItems(items, query);
            }}
          />
          {/* 0.9.2: our side menu — the "+" inserts above/below (LoomyAddButton)
              next to the stock drag handle (Delete / Colors / table headers). */}
          <SideMenuController sideMenu={renderSideMenu} />
        </BlockNoteView>
      </div>

      {iconPicker && (
        <IconPicker
          editor={editor}
          x={iconPicker.x}
          y={iconPicker.y}
          onClose={() => setIconPicker(null)}
        />
      )}

      {toast && (
        <div className="le-toast" contentEditable={false}>
          <span className="msr">rocket_launch</span>
          {toast}
        </div>
      )}
    </div>
  );
}

/* ---- Slash-menu items for the custom blocks (free Custom Blocks API) ---- */

const msrIcon = (name: string) => <span className="msr le-sm-icon">{name}</span>;

/** "Table" — replaces BN's default item so /table and the toolbar's Table
 *  button insert the SAME 2×3 empty table (host bug report #2: the two paths
 *  used to differ in size, header row and pre-filled column names). */
const insertTableItem = (editor: LoomyEditorInstance) => ({
  title: "Table",
  subtext: "2 rows × 3 columns — add more with the handles",
  onItemClick: () =>
    insertOrUpdateBlockForSlashMenu(editor, makeTableBlock() as any),
  aliases: ["table", "grid", "matrix", "2x3"],
  group: "Basic blocks",
  icon: msrIcon("grid_on"),
});

/** "Icon" — replaces the default emoji item: opens the floating icon picker
 *  (Material Symbols, inserted as tiny inline SVGs that round-trip HTML). */
const insertIconItem = (open: () => void) => ({
  title: "Icon",
  subtext: "Insert a small inline icon",
  onItemClick: open,
  aliases: ["icon", "symbol", "glyph", "logo", "emoji"],
  group: "Media",
  icon: msrIcon("interests"),
});

const insertCalloutItem = (editor: LoomyEditorInstance) => ({
  title: "Callout",
  subtext: "Loomy's tinted note panel — click the icon to change type",
  // Inserted EMPTY — no pre-filled text inside the callout.
  onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "loomyCallout" }),
  aliases: ["callout", "note", "alert", "info", "panel"],
  group: "Loomy blocks",
  icon: msrIcon("info"),
});

const insertCollapsibleItem = (editor: LoomyEditorInstance) => ({
  title: "Collapsible",
  subtext: "Expandable section with editable children",
  onItemClick: () =>
    insertOrUpdateBlockForSlashMenu(editor, {
      type: "loomyCollapsible",
      props: { summary: "Toggle title", collapsed: false },
      children: [{ type: "paragraph" }],
    }),
  aliases: ["collapsible", "collapse", "expand", "toggle", "details"],
  group: "Loomy blocks",
  icon: msrIcon("unfold_more"),
});

const insertTabsItem = (editor: LoomyEditorInstance) => ({
  title: "Tabs",
  subtext: "Confluence-style tab set (experiment)",
  onItemClick: () =>
    insertOrUpdateBlockForSlashMenu(editor, {
      type: "loomyTabs",
      props: { activeTab: 0 },
      children: [
        { type: "loomyTabPane", props: { title: "Tab 1" }, children: [{ type: "paragraph" }] },
        { type: "loomyTabPane", props: { title: "Tab 2" }, children: [{ type: "paragraph" }] },
      ],
    }),
  aliases: ["tabs", "tab", "panels"],
  group: "Loomy blocks",
  icon: msrIcon("tab"),
});
