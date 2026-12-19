import { useCallback, useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { useEditorState } from "@blocknote/react";
import type { LoomyEditorInstance } from "./schema";
import type { DebugView } from "./DebugDrawer";
import { SearchControl } from "./SearchControl";
import { PAGE_FONTS, pageFontFamily, type PageFontId } from "../lib/pageFonts";

/* ------------------------------------------------------------------ *
 * Block kinds of the first dropdown — Confluence style:              *
 * Paragraph, Quote, Heading 1-3.                                     *
 * ------------------------------------------------------------------ */
const BLOCK_KINDS = [
  { key: "paragraph", label: "Paragraph", preview: "le-bt-p" },
  { key: "quote", label: "Quote", preview: "le-bt-quote" },
  { key: "h1", label: "Heading 1", preview: "le-bt-h1" },
  { key: "h2", label: "Heading 2", preview: "le-bt-h2" },
  { key: "h3", label: "Heading 3", preview: "le-bt-h3" },
] as const;
type BlockKind = (typeof BLOCK_KINDS)[number]["key"];

/* Text & background color palette — the nine names BlockNote's FREE core
 * knows natively (same names its CSS, HTML export and Markdown round-trips
 * use), with the exact hex each name is rendered in. These names are the
 * only ones BN's core CSS can render in-editor, so the palette shows
 * exactly these nine + "default".
 * Colors are INLINE styles (marks on the selected text only) — never
 * block/line-wide (that's what the side-menu "Colors" item does). */
const TEXT_COLORS = [
  { name: "gray", hex: "#9b9a97" },
  { name: "brown", hex: "#64473a" },
  { name: "red", hex: "#e03e3e" },
  { name: "orange", hex: "#d9730d" },
  { name: "yellow", hex: "#dfab01" },
  { name: "green", hex: "#4d6461" },
  { name: "blue", hex: "#0b6e99" },
  { name: "purple", hex: "#6940a5" },
  { name: "pink", hex: "#ad1a72" },
] as const;

const BG_COLORS = [
  { name: "gray", hex: "#ebeced" },
  { name: "brown", hex: "#e9e5e3" },
  { name: "red", hex: "#fbe4e4" },
  { name: "orange", hex: "#f6e9d9" },
  { name: "yellow", hex: "#fbf3db" },
  { name: "green", hex: "#ddedea" },
  { name: "blue", hex: "#ddebf1" },
  { name: "purple", hex: "#eae4f2" },
  { name: "pink", hex: "#f4dfeb" },
] as const;

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const hexOf = (palette: readonly { name: string; hex: string }[], name: string) =>
  palette.find((c) => c.name === name)?.hex;

/** Toolbar dropdown panels. Background color lives INSIDE the color panel
 *  (two sections), so there is no separate "bg" trigger anymore.
 *  The compact +v trigger hosts Markdown Mode and the Export sub-list
 *  (Export as HTML / Export as JSON, both using the existing drawer). */
type MenuKind = "font" | "type" | "color" | "more" | "debug" | "link" | "help";
const MENU_WIDTH: Record<MenuKind, number> = {
  font: 210,
  type: 210,
  color: 248,
  more: 230,
  debug: 230,
  link: 330,
  help: 330,
};

/**
 * Walks up the block tree from the block the caret is in and returns the
 * types of the block plus all its ancestors — so a paragraph nested inside a
 * bullet list still lights the bullet-list button up.
 */
function ancestorTypes(editor: BlockNoteEditor<any, any, any>, blockId: string): string[] {
  const found: string[] = [];
  const walk = (blocks: any[], path: string[]): boolean => {
    for (const b of blocks) {
      const next = [...path, b.type];
      if (b.id === blockId) {
        found.push(...next);
        return true;
      }
      if (b.children && walk(b.children, next)) return true;
    }
    return false;
  };
  walk(editor.document, []);
  return found;
}

/**
 * 0.9.2 → 0.9.3 (host bug #3): ONE shape for both insert paths (this exact
 * function is also used by the /table item in LoomyEditor.tsx, which
 * replaces BN's default item): 2 rows × 3 columns, empty cells — and the
 * HEADER ROW IS BACK (headerRows: 1). The 0.9.2 unification had dropped it,
 * which the host reported as a regression; both /table and the toolbar
 * button again render the first row as a proper header. Column borders are
 * drawn in loomy-editor.css, and column widths are preserved end-to-end
 * (see PageView.decorateBody).
 */
export function makeTableBlock() {
  return {
    type: "table" as const,
    content: {
      type: "tableContent" as const,
      headerRows: 1 as const,
      rows: Array.from({ length: 2 }, () => ({
        cells: Array.from({ length: 3 }, () => " " as const),
      })),
    },
  };
}

export interface ToolbarProps {
  editor: LoomyEditorInstance;
  saveState: "saved" | "saving";
  readOnly?: boolean;
  onPublish: () => void;
  /** 0.9.1 host-requested addition (optional, additive): when provided,
   *  a Cancel button renders BESIDE Publish and calls this — the host's
   *  "discard changes" semantics. Absent → no button, POC unchanged. */
  onCancel?: () => void;
  /** Opens the floating "Add icon" picker (owned by LoomyEditor). */
  onOpenIconPicker: () => void;
  /** Opens the existing right-side drawer (Exported HTML / JSON). */
  onOpenDebug: (view: DebugView) => void;
  /** Additional authoring mode; rich BlockNote behavior is left untouched. */
  markdownMode: boolean;
  onToggleMarkdownMode: () => void;
  /** Page-level typography; code stays fixed to --mono (Consolas). */
  pageFont?: PageFontId;
  onPageFontChange?: (font: PageFontId) => void;
}

/**
 * The fixed Loomy toolbar — Confluence-style layout:
 *
 * [Paragraph ▾] | B I U | [A▾ color] [▨▾ color] | • 1. ✓ | ⇤ ⇥ |
 * align-left/center/right | table image link | ⋯ more | + add | ↶ ↷ |
 * … spacer … search, help, autosave chip, Publish
 *
 * ONE shared hover label for the whole bar; the dropdown panels render at
 * the wrapper level (never clipped by the horizontally scrollable row).
 */
export function Toolbar({ editor, saveState, readOnly, onPublish, onCancel, onOpenIconPicker, onOpenDebug, markdownMode, onToggleMarkdownMode, pageFont = "inter", onPageFontChange }: ToolbarProps) {
  const [menu, setMenu] = useState<MenuKind | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [menuLeft, setMenuLeft] = useState(0);
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const triggerRefs = useRef<Record<MenuKind, HTMLButtonElement | null>>({
    font: null, type: null, color: null, more: null, debug: null, link: null, help: null,
  });

  // ---- horizontal-scroll affordance ----------------------------------------
  // The toolbar row hides its scrollbar (it would fight the panels), so the
  // ONLY hint that more buttons sit off-screen is the edge fade + chevron
  // below. Both are driven by real scroll state — never shown when the row
  // fits, so they double as a "there IS more" signal.
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fades, setFades] = useState({ left: false, right: false });
  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setFades({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
  }, []);
  useEffect(() => {
    updateFades();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateFades]);
  // Link-panel fields (opened via the Link button — replaces window.prompt).
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const linkUrlRef = useRef<HTMLInputElement>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const block = editor.getTextCursorPosition().block;
      const chain = ancestorTypes(editor, block.id);
      const styles = editor.getActiveStyles() as Record<string, unknown>;
      const type = block.type as string;
      const level = (block.props as any).level as number | undefined;

      // Alignment inside tables: when the caret is in a cell, BN reports the
      // TABLE block as the cursor block. Cells carry their own textAlignment
      // prop, so we locate the caret cell (row/col from the PM selection) and
      // align THAT cell — the buttons then work on table text too.
      const inTable = type === "table";
      let cellAlign: string | undefined;
      let cellPos: { row: number; col: number } | null = null;
      if (inTable) {
        try {
          const { $from } = editor.prosemirrorView.state.selection;
          let depth = $from.depth;
          while (
            depth > 0 &&
            $from.node(depth).type.name !== "tableCell" &&
            $from.node(depth).type.name !== "tableHeader"
          ) depth--;
          if (depth > 0) {
            const col = $from.index(depth - 1);
            const row = $from.index(depth - 2);
            cellPos = { row, col };
            cellAlign = (block as any).content?.rows?.[row]?.cells?.[col]?.props?.textAlignment;
          }
        } catch {
          // selection not inside a cell — keep buttons disabled
        }
      }

      return {
        block,
        blockLabel:
          type === "heading" && (level === 1 || level === 2 || level === 3)
            ? `Heading ${level}`
            : type === "quote" ? "Quote"
            : type === "bulletListItem" ? "Bulleted list"
            : type === "numberedListItem" ? "Numbered list"
            : type === "checkListItem" ? "To-do"
            : type === "codeBlock" ? "Code block"
            : "Paragraph",
        blockKind:
          type === "heading" && (level === 1 || level === 2 || level === 3)
            ? `h${level}`
            : type === "quote" ? "quote"
            : "paragraph",
        bold: !!styles.bold,
        italic: !!styles.italic,
        underline: !!styles.underline,
        strike: !!styles.strike,
        code: !!styles.code,
        textColor: (styles.textColor as string) || "default",
        backgroundColor: (styles.backgroundColor as string) || "default",
        inBulletList: chain.includes("bulletListItem"),
        inNumberedList: chain.includes("numberedListItem"),
        inCheckList: chain.includes("checkListItem"),
        canNest: editor.canNestBlock(),
        canUnnest: editor.canUnnestBlock(),
        // text alignment: blocks with the prop, OR the caret cell of a table
        align: inTable ? (cellAlign || "left") : (((block.props as any).textAlignment as string) || "left"),
        canAlign: inTable
          ? cellPos !== null
          : !!(editor.schema.blockSchema as any)[type]?.propSchema?.textAlignment &&
            type !== "codeBlock",
      };
    },
  });

  // ---- hover label: one shared tooltip for the whole bar -------------------
  const showTipFor = useCallback((el: HTMLElement | null) => {
    const wrap = wrapRef.current;
    const target = el?.closest("[data-tip]") as HTMLElement | null;
    if (!wrap || !target) {
      setTip(null);
      return;
    }
    const r = target.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    setTip({ text: target.dataset.tip!, left: r.left - w.left + r.width / 2, top: r.bottom - w.top + 6 });
  }, []);

  const onMouseOver = useCallback(
    (e: React.MouseEvent) => showTipFor(e.target as HTMLElement),
    [showTipFor],
  );

  // ---- open a dropdown panel anchored to its trigger ----------------------
  // Panels render at the WRAPPER level (below), out of the scrollable row's
  // overflow-x clip; `left` is measured from the trigger button.
  const toggleMenu = (kind: MenuKind) => {
    if (menu === kind) {
      setMenu(null);
      return;
    }
    const wrap = wrapRef.current;
    const trigger = triggerRefs.current[kind];
    if (wrap && trigger) {
      const wr = wrap.getBoundingClientRect();
      const r = trigger.getBoundingClientRect();
      const maxLeft = wr.width - MENU_WIDTH[kind] - 4;
      setMenuLeft(Math.max(0, Math.min(r.left - wr.left, maxLeft)));
    }
    if (kind === "link") {
      // Prefill from the current selection (kept alive because the toolbar
      // buttons preventDefault on mousedown — focus never leaves the editor).
      setLinkText(editor.getSelectedText() ?? "");
      setLinkUrl(editor.getSelectedLinkUrl() ?? "");
      requestAnimationFrame(() => linkUrlRef.current?.focus());
    }
    setMenu(kind);
  };

  // ---- close dropdown panels on outside click / Escape ---------------------
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    if (menu !== "debug") setExportOpen(false);
  }, [menu]);

  // ---- commands ------------------------------------------------------------
  const applyBlockType = (kind: BlockKind) => {
    const block = editor.getTextCursorPosition().block;
    if (kind === "paragraph") editor.updateBlock(block, { type: "paragraph" });
    else if (kind === "quote") editor.updateBlock(block, { type: "quote" });
    else editor.updateBlock(block, { type: "heading", props: { level: Number(kind.slice(1)) } });
    setMenu(null);
    editor.focus();
  };

  const toggleList = (kind: "bulletListItem" | "numberedListItem" | "checkListItem") => {
    const block = editor.getTextCursorPosition().block;
    const chain = ancestorTypes(editor, block.id);
    // Re-click while the caret is in (or under) this list kind → paragraph.
    // (Confluence pattern: the button toggles the list off.)
    if (chain.includes(kind)) {
      editor.updateBlock(block, { type: "paragraph" });
    } else {
      editor.updateBlock(block, { type: kind });
    }
    editor.focus();
  };

  const setAlignment = (a: "left" | "center" | "right") => {
    const block = editor.getTextCursorPosition().block;
    if ((block.type as string) === "table") {
      // caret is in a cell — align THAT cell (find row/col from the selection)
      try {
        const { $from } = editor.prosemirrorView.state.selection;
        let depth = $from.depth;
        while (
          depth > 0 &&
          $from.node(depth).type.name !== "tableCell" &&
          $from.node(depth).type.name !== "tableHeader"
        ) depth--;
        if (depth > 0) {
          const col = $from.index(depth - 1);
          const row = $from.index(depth - 2);
          const content = (block as any).content;
          const rows = content.rows.map((r: any, ri: number) =>
            ri === row
              ? {
                  ...r,
                  cells: r.cells.map((c: any, ci: number) =>
                    ci === col
                      ? { ...c, props: { ...c.props, textAlignment: a } }
                      : c,
                  ),
                }
              : r,
          );
          editor.updateBlock(block, { content: { ...content, rows } } as any);
        }
      } catch {
        // ignore — selection not resolvable to a cell
      }
    } else {
      editor.updateBlock(block, { props: { textAlignment: a } } as any);
    }
    editor.focus();
  };

  const insertTable = () => {
    const block = editor.getTextCursorPosition().block;
    editor.insertBlocks([makeTableBlock() as any], block, "after");
    editor.focus();
  };

  // ---- link panel (replaces window.prompt) ---------------------------------
  const submitLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const text = linkText.trim();
    const finalUrl = /^[a-z][a-z0-9+.-]*:|^[/#]/i.test(url) ? url : `https://${url}`;
    const selEmpty = editor.prosemirrorView.state.selection.empty;
    if (text) editor.createLink(finalUrl, text);
    else if (!selEmpty) editor.createLink(finalUrl);
    else editor.createLink(finalUrl, finalUrl);
    setMenu(null);
    editor.focus();
  };

  // ---- image upload (unchanged from v1) ------------------------------------
  const onImagePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    const block = editor.getTextCursorPosition().block;
    editor.insertBlocks(
      [{ type: "image", props: { url: dataUrl, caption: "" } }],
      block,
      "after",
    );
    editor.focus();
  };

  // ---- text / background color --------------------------------------------
  // Selection-only by design: `addStyles` sets the textColor /
  // backgroundColor MARKS on the current text selection — a block/line is
  // never touched. With a plain caret the color becomes the style for the
  // text typed next (same stored-mark behavior as the B/I/U buttons).
  const applyColor = (kind: "textColor" | "backgroundColor", value: string) => {
    if (value === "default") editor.removeStyles({ [kind]: "default" } as any);
    else editor.addStyles({ [kind]: value } as any);
    editor.focus();
  };

  const clearFormatting = () => {
    editor.removeStyles({
      bold: true, italic: true, underline: true, strike: true, code: true,
      textColor: "default", backgroundColor: "default",
    } as any);
    setMenu(null);
    editor.focus();
  };

  const insertCodeBlock = () => {
    const block = editor.getTextCursorPosition().block;
    if (block.type === "codeBlock") editor.updateBlock(block, { type: "paragraph" });
    else editor.updateBlock(block, { type: "codeBlock", props: { language: "text" } });
    setMenu(null);
    editor.focus();
  };

  // ---- button helpers -------------------------------------------------------
  const btn = (
    key: string,
    tipLabel: string,
    content: React.ReactNode,
    action: () => void,
    opts: { active?: boolean; open?: boolean; className?: string; disabled?: boolean } = {},
  ) => (
    <button
      key={key}
      type="button"
      className={`le-tbtn${opts.className ? ` ${opts.className}` : ""}${opts.active ? " active" : ""}${opts.open ? " on" : ""}`}
      data-tip={tipLabel}
      disabled={opts.disabled || readOnly}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setMenu(null);
        action();
      }}
    >
      {content}
    </button>
  );

  // Dropdown trigger button (text + caret), e.g. the Paragraph selector.
  const ddTrigger = (
    kind: MenuKind,
    tipLabel: string,
    inner: React.ReactNode,
    className = "",
  ) => (
    <button
      ref={(el) => { triggerRefs.current[kind] = el; }}
      type="button"
      className={`le-tbtn txt le-dd-trigger${menu === kind ? " on" : ""} ${className}`}
      data-tip={tipLabel}
      disabled={readOnly}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => toggleMenu(kind)}
    >
      {inner}
      <span className="msr le-dd-caret">expand_more</span>
    </button>
  );

  // Icon-only dropdown trigger (⋯ / +). MUST register its ref — toggleMenu
  // measures the trigger from triggerRefs; without it menuLeft stays 0 and
  // the panel opens at the far left of the page.
  const iconBtn = (kind: MenuKind, tipLabel: string, iconName: string, suffix?: React.ReactNode) => (
    <button
      key={kind}
      ref={(el) => { triggerRefs.current[kind] = el; }}
      type="button"
      className={`le-tbtn${suffix ? " le-plus-trigger" : ""}${menu === kind ? " on" : ""}`}
      data-tip={tipLabel}
      aria-label={tipLabel}
      disabled={readOnly}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => toggleMenu(kind)}
    >
      <span className="msr">{iconName}</span>
      {suffix}
    </button>
  );

  // One swatch inside the color palette grids.
  const swatch = (
    key: string,
    kind: "textColor" | "backgroundColor",
    name: string,
    label: string,
    chip: React.ReactNode,
    active: boolean,
  ) => (
    <button
      key={key}
      type="button"
      className={`le-cswatch${active ? " on" : ""}`}
      data-tip={label}
      disabled={readOnly}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => applyColor(kind, name)}
    >
      {chip}
    </button>
  );

  // Palette sections — shared by both color triggers (order swapped so the
  // relevant section is on top). Fixed size, compact 5-column grids.
  const colorSection = (kind: "textColor" | "backgroundColor") => {
    const isText = kind === "textColor";
    const cur = isText ? state.textColor : state.backgroundColor;
    const palette = isText ? TEXT_COLORS : BG_COLORS;
    return (
      <div key={kind}>
        <div className="le-color-sec">{isText ? "Text color" : "Background color"}</div>
        <div className="le-color-grid">
          {swatch(
            `${kind}-default`, kind, "default", isText ? "Default text" : "No background",
            isText ? <span className="le-chip none">A</span> : <span className="le-chip nonebg" />,
            cur === "default",
          )}
          {palette.map((c) =>
            swatch(
              `${kind}-${c.name}`, kind, c.name,
              isText ? `${cap(c.name)} text` : `${cap(c.name)} background`,
              isText
                ? <span className="le-chip" style={{ color: c.hex }}>A</span>
                : <span className="le-chip bg" style={{ background: c.hex }} />,
              cur === c.name,
            ),
          )}
        </div>
      </div>
    );
  };

  const ddItem = (
    key: string,
    label: string,
    icon: React.ReactNode,
    action: () => void,
    opts: { active?: boolean; preview?: string; hint?: string } = {},
  ) => (
    <button
      key={key}
      type="button"
      className={`le-dd-item${opts.active ? " on" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => { setMenu(null); action(); }}
    >
      {icon}
      <span className={opts.preview}>{label}</span>
      {opts.hint && <span className="le-dd-sub">{opts.hint}</span>}
      {opts.active && <span className="msr le-dd-check">check</span>}
    </button>
  );

  return (
    <div className="le-toolbar-wrap" ref={wrapRef} onMouseOver={onMouseOver} onMouseLeave={() => setTip(null)}>
      <div className="le-toolbar-scroll">
        <div
          className="le-toolbar"
          ref={scrollRef}
          onScroll={() => { setMenu(null); updateFades(); }}
        >
        {/* page font stays available in rich AND Markdown modes */}
        {ddTrigger(
          "font",
          "Page font",
          <span className="le-dd-glyph" style={{ fontFamily: pageFontFamily(pageFont) }}>
            {PAGE_FONTS.find((font) => font.id === pageFont)?.label ?? "Inter"}
          </span>,
          "le-font-trigger",
        )}

        {!markdownMode && (
          <>
        {/* 1 — block type: Paragraph ▾ (Paragraph / Quote / H1 / H2 / H3) */}
        {ddTrigger("type", "Text style",
          <span className="le-dd-glyph">{state.blockLabel}</span>, "le-dd-type")}

        <div className="le-tsep" />

        {/* 2 — character formatting */}
        {btn("b", "Bold (Ctrl+B)", <span className="le-fmt-b">B</span>, () => {
          editor.toggleStyles({ bold: !state.bold });
          editor.focus();
        }, { active: state.bold })}
        {btn("i", "Italic (Ctrl+I)", <span className="le-fmt-i">I</span>, () => {
          editor.toggleStyles({ italic: !state.italic });
          editor.focus();
        }, { active: state.italic })}
        {btn("u", "Underline (Ctrl+U)", <span className="le-fmt-u">U</span>, () => {
          editor.toggleStyles({ underline: !state.underline });
          editor.focus();
        }, { active: state.underline })}

        <div className="le-tsep" />

        {/* 3 — ONE color trigger: text color + background color sections
               live in the same panel (like Google Docs) */}
        {ddTrigger("color", "Text & background color",
          <span className="le-color-wrap">
            <span className="le-color-glyph">A</span>
            <span
              className="le-color-bar"
              style={
                state.textColor !== "default"
                  ? { background: hexOf(TEXT_COLORS, state.textColor) ?? "var(--text)" }
                  : undefined
              }
            />
          </span>)}

        <div className="le-tsep" />

        {/* 4 — lists */}
        {btn("ul", "Bulleted list (Ctrl+Shift+8)", <span className="msr">format_list_bulleted</span>, () => toggleList("bulletListItem"), { active: state.inBulletList })}
        {btn("ol", "Numbered list (Ctrl+Shift+7)", <span className="msr">format_list_numbered</span>, () => toggleList("numberedListItem"), { active: state.inNumberedList })}
        {btn("cl", "Checklist (Ctrl+Shift+9)", <span className="msr">checklist</span>, () => toggleList("checkListItem"), { active: state.inCheckList })}

        <div className="le-tsep" />

        {/* 5 — indent (nest / unnest the current block) */}
        {btn("out", "Decrease indent (Shift+Tab)", <span className="msr">format_indent_decrease</span>, () => {
          editor.focus();
          editor.unnestBlock();
        }, { disabled: !state.canUnnest })}
        {btn("in", "Increase indent (Tab)", <span className="msr">format_indent_increase</span>, () => {
          editor.focus();
          editor.nestBlock();
        }, { disabled: !state.canNest })}

        <div className="le-tsep" />

        {/* 6 — alignment */}
        {btn("al", "Align left", <span className="msr">format_align_left</span>, () => setAlignment("left"), { active: state.canAlign && state.align === "left", disabled: !state.canAlign })}
        {btn("ac", "Align center", <span className="msr">format_align_center</span>, () => setAlignment("center"), { active: state.canAlign && state.align === "center", disabled: !state.canAlign })}
        {btn("ar", "Align right", <span className="msr">format_align_right</span>, () => setAlignment("right"), { active: state.canAlign && state.align === "right", disabled: !state.canAlign })}

        <div className="le-tsep" />

        {/* 7 — inserts */}
        {btn("table", "Table", <span className="msr">table_chart</span>, insertTable)}
        {btn("img", "Image", <span className="msr">image</span>, () => imgInputRef.current?.click())}
        {/* Link — opens the insertion panel (replaces the old window.prompt) */}
        <button
          ref={(el) => { triggerRefs.current.link = el; }}
          type="button"
          className={`le-tbtn${menu === "link" ? " on" : ""}`}
          data-tip="Link"
          disabled={readOnly}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleMenu("link")}
        >
          <span className="msr">link</span>
        </button>

        {/* 8 — more formatting + add-on blocks */}
        {iconBtn("more", "More formatting", "more_horiz")}
          </>
        )}
        {markdownMode && (
          <span className="le-markdown-mode-label">Markdown Mode</span>
        )}
        {/* compact +v trigger: add icon + a real downward chevron icon */}
        {iconBtn("debug", "+v", "add", <span className="msr le-plus-v">expand_more</span>)}

        <div className="le-tsep" />

        {/* 9 — undo / redo */}
        {btn("undo", "Undo (Ctrl+Z)", <span className="msr">undo</span>, () => {
          editor.undo();
          editor.focus();
        })}
        {btn("redo", "Redo (Ctrl+Shift+Z)", <span className="msr">redo</span>, () => {
          editor.redo();
          editor.focus();
        })}
        </div>

        {/* scroll affordance — fades + chevrons, shown only while there is
            more content off-screen (state computed in updateFades) */}
        <div className={`le-fade left${fades.left ? " show" : ""}`}>
          <span className="msr">chevron_left</span>
        </div>
        <div className={`le-fade right${fades.right ? " show" : ""}`}>
          <span className="msr">chevron_right</span>
        </div>
      </div>

      {/* right side: search, help, autosave chip, Publish (never scrolls away) */}
      <div className="le-right">
        {!markdownMode && <SearchControl editor={editor} readOnly={readOnly} />}
        {!markdownMode && (
          <button
            ref={(el) => { triggerRefs.current.help = el; }}
            type="button"
            className={`le-tbtn${menu === "help" ? " on" : ""}`}
            data-tip="Keyboard shortcuts"
            disabled={readOnly}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleMenu("help")}
          >
            <span className="msr">help</span>
          </button>
        )}
        <span className={`le-save-chip${saveState === "saved" ? " ok" : ""}`}>
          <span className="msr">{saveState === "saved" ? "check_circle" : "schedule"}</span>
          {saveState === "saved" ? "All changes saved" : "Saving…"}
        </span>
        {/* 0.9.1: Cancel (discard changes) — rendered only when the host
            passes onCancel; same geometry as Publish, secondary styling */}
        {onCancel && (
          <button
            type="button"
            className="le-btn-cancel"
            data-tip="Discard changes"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCancel}
          >
            <span className="msr">close</span>
            Cancel
          </button>
        )}
        <button type="button" className="le-btn-publish" onMouseDown={(e) => e.preventDefault()} onClick={onPublish}>
          <span className="msr">rocket_launch</span>
          Publish
        </button>
      </div>

      {menu === "font" && (
        <div className="le-panel list" style={{ left: menuLeft }} contentEditable={false}>
          {PAGE_FONTS.map((font) =>
            ddItem(
              font.id,
              font.label,
              <span className="le-dd-tag le-font-preview" style={{ fontFamily: font.family }}>Aa</span>,
              () => onPageFontChange?.(font.id),
              { active: pageFont === font.id },
            ),
          )}
        </div>
      )}

      {/* THE shared hover label — one element, positioned below the hovered
          button, on the wrapper (position: relative via sticky), so the
          scrollable row can never clip it. */}
      {tip && (
        <div className="le-ttip" style={{ left: tip.left, top: tip.top }}>
          {tip.text}
        </div>
      )}

      {/* The dropdown panels — rendered HERE at the wrapper level, because the
          toolbar row is horizontally scrollable (overflow-x:auto) and would
          clip any panel extending below the bar. */}
      {menu === "type" && (
        <div className="le-panel type" style={{ left: menuLeft }} contentEditable={false}>
          {BLOCK_KINDS.map((k) =>
            ddItem(
              k.key,
              k.label,
              <span className={`le-dd-tag ${k.preview}`}>
                {k.key === "paragraph" ? "¶" : k.key === "quote" ? "❝" : k.key.toUpperCase()}
              </span>,
              () => applyBlockType(k.key),
              { active: state.blockKind === k.key, preview: k.preview },
            ),
          )}
        </div>
      )}

      {menu === "color" && (
        <div className="le-panel color" style={{ left: menuLeft }} contentEditable={false}>
          {colorSection("textColor")}
          {colorSection("backgroundColor")}
          <div className="le-color-note">Applies to the selected text</div>
        </div>
      )}

      {menu === "more" && (
        <div className="le-panel list" style={{ left: menuLeft }} contentEditable={false}>
          {ddItem("strike", "Strikethrough", <span className="le-fmt-s dd-g">S</span>, () => {
            editor.toggleStyles({ strike: !state.strike });
            editor.focus();
          }, { active: state.strike })}
          {ddItem("code", "Inline code", <span className="msr le-dd-ico">code</span>, () => {
            editor.toggleStyles({ code: !state.code });
            editor.focus();
          }, { active: state.code })}
          {state.block.type === "image" && ddItem("caption", "Edit caption…", <span className="msr le-dd-ico">notes</span>, () => {
            const block = editor.getTextCursorPosition().block;
            const caption = window.prompt("Image caption:", (block.props as any).caption ?? "");
            if (caption === null) return;
            editor.updateBlock(block, { props: { caption } } as any);
            editor.focus();
          })}
          <div className="le-dd-sep" />
          {ddItem("clear", "Clear formatting", <span className="msr le-dd-ico">format_color_reset</span>, clearFormatting)}
          {/* 0.9.2: the block inserts that used to live in the + dropdown moved
              here (host-requested reorganization) — the + dropdown is reserved
              for upcoming features and renders empty for now. */}
          <div className="le-dd-sep" />
          {ddItem("icon", "Icon", <span className="msr le-dd-ico">interests</span>, onOpenIconPicker, { hint: "inline" })}
          {ddItem("callout", "Callout", <span className="msr le-dd-ico">info</span>, () => {
            insertOrUpdateBlockForSlashMenu(editor, { type: "loomyCallout" } as any);
            editor.focus();
          }, { hint: "panel" })}
          {ddItem("collapsible", "Collapsible", <span className="msr le-dd-ico">unfold_more</span>, () => {
            insertOrUpdateBlockForSlashMenu(editor, {
              type: "loomyCollapsible",
              props: { summary: "Toggle title", collapsed: false },
              children: [{ type: "paragraph" }],
            } as any);
            editor.focus();
          })}
          {ddItem("divider", "Divider", <span className="msr le-dd-ico">horizontal_rule</span>, () => {
            insertOrUpdateBlockForSlashMenu(editor, { type: "divider" } as any);
            editor.focus();
          })}
          <div className="le-dd-sep" />
          {ddItem("codeblock", "Code block", <span className="msr le-dd-ico">terminal</span>, insertCodeBlock)}
        </div>
      )}

      {/* +v: Markdown Mode is an authoring toggle; HTML/JSON exports keep
          their original right-side drawers under one Export sub-list. */}
      {menu === "debug" && (
        <div className="le-panel list" style={{ left: menuLeft }} contentEditable={false}>
          {ddItem(
            "dbg-md-mode",
            "Markdown Mode",
            <span className="msr le-dd-ico">edit_note</span>,
            onToggleMarkdownMode,
            { active: markdownMode, hint: markdownMode ? "on" : "editor" },
          )}
          <div className="le-dd-sep" />
          <button
            type="button"
            className="le-dd-item"
            aria-expanded={exportOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setExportOpen((v) => !v)}
          >
            <span className="msr le-dd-ico">download</span>
            <span>Export</span>
            <span className={`msr le-dd-chevron${exportOpen ? " open" : ""}`}>chevron_right</span>
          </button>
          {exportOpen && (
            <div className="le-dd-sublist" role="group" aria-label="Export">
              {ddItem("dbg-html", "Export as HTML", <span className="msr le-dd-ico">code</span>, () => onOpenDebug("html"), { hint: "side panel" })}
              {ddItem("dbg-json", "Export as JSON", <span className="msr le-dd-ico">data_object</span>, () => onOpenDebug("json"), { hint: "blocks" })}
            </div>
          )}
        </div>
      )}

      {menu === "link" && (
        <div className="le-panel link" style={{ left: menuLeft }} contentEditable={false}>
          <div className="le-link-row">
            <label>Text</label>
            <input
              value={linkText}
              placeholder="Link text (optional with a selection)"
              spellCheck={false}
              onChange={(e) => setLinkText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitLink()}
            />
          </div>
          <div className="le-link-row">
            <label>URL</label>
            <input
              ref={linkUrlRef}
              value={linkUrl}
              placeholder="https://…"
              spellCheck={false}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitLink()}
            />
          </div>
          <div className="le-link-actions">
            <span className="le-link-hint">Enter to insert · Esc to close</span>
            <button
              type="button"
              className="le-link-insert"
              disabled={!linkUrl.trim()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={submitLink}
            >
              Insert link
            </button>
          </div>
        </div>
      )}

      {menu === "help" && (
        <div className="le-panel help" style={{ left: menuLeft }} contentEditable={false}>
          <div className="le-help-col">
            <div className="le-help-h">Formatting</div>
            <div className="le-help-row"><span>Bold</span><kbd>Ctrl B</kbd></div>
            <div className="le-help-row"><span>Italic</span><kbd>Ctrl I</kbd></div>
            <div className="le-help-row"><span>Underline</span><kbd>Ctrl U</kbd></div>
            <div className="le-help-row"><span>Undo / Redo</span><span><kbd>Ctrl Z</kbd> <kbd>Ctrl ⇧ Z</kbd></span></div>
            <div className="le-help-h">Blocks</div>
            <div className="le-help-row"><span>Paragraph</span><kbd>Ctrl Alt 0</kbd></div>
            <div className="le-help-row"><span>Heading 1–6</span><kbd>Ctrl Alt 1…6</kbd></div>
            <div className="le-help-row"><span>Bulleted list</span><kbd>Ctrl ⇧ 8</kbd></div>
            <div className="le-help-row"><span>Numbered list</span><kbd>Ctrl ⇧ 7</kbd></div>
            <div className="le-help-row"><span>Checklist</span><kbd>Ctrl ⇧ 9</kbd></div>
            <div className="le-help-row"><span>Toggle list</span><kbd>Ctrl ⇧ 6</kbd></div>
          </div>
          <div className="le-help-col">
            <div className="le-help-h">Editing</div>
            <div className="le-help-row"><span>Block menu</span><kbd>/</kbd></div>
            <div className="le-help-row"><span>Emoji</span><kbd>:</kbd></div>
            <div className="le-help-row"><span>Add block above/below</span><span>drag menu <span className="msr le-help-ico">more_vert</span></span></div>
            <div className="le-help-row"><span>Indent / outdent</span><span><kbd>Tab</kbd> <kbd>⇧ Tab</kbd></span></div>
            <div className="le-help-row"><span>Search page</span><span>toolbar <span className="msr le-help-ico">search</span></span></div>
            <div className="le-help-row"><span>Exit toggle content</span><span><kbd>Enter</kbd> ×2 on empty line</span></div>
            <div className="le-help-note">
              <span className="msr">tips_and_updates</span>
              The fixed toolbar, the <b>/ slash menu</b> and the <b>⋯ menu</b> insert
              the same blocks — <b>Icon</b> drops a small inline symbol into the text,
              and the <b>drag-handle menu</b> beside a block adds an empty block
              above or below (plus delete, colors, table headers).
            </div>
          </div>
        </div>
      )}

      {/* hidden input for the Image button */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={onImagePicked}
      />
    </div>
  );
}
