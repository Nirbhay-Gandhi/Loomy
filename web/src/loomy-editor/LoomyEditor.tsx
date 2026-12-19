import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
import { syntaxHighlighter } from "@blocknote/code-block";
// BlockNote's own styles (mantine UI variant) — required chrome for the
// editor content, menus, drag handles, table handles, link toolbar…
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { Toolbar, makeTableBlock } from "./Toolbar";
import { LoomyDragHandleMenu } from "./DragHandleMenu";
import { DebugDrawer } from "./DebugDrawer";
import type { DebugView } from "./DebugDrawer";
import { IconPicker } from "./IconPicker";
import { loomySchema } from "./schema";
import type { LoomyEditorInstance } from "./schema";
import { LOOMY_LANGUAGES } from "./blocks/languages";
import { pageFontFamily, type PageFontId } from "../lib/pageFonts";
import "./loomy-editor.css";

export interface LoomyEditorProps {
  /** Seed document — Loomy's saved page HTML. Parsed once, on mount. */
  initialHtml?: string;
  /**
   * Fired (debounced — see emit below) with the exported HTML of the whole
   * document — the exact string Loomy would autosave. `info.markdown` carries
   * the Markdown export. 0.9.3: emission is debounced 300 ms so a keystroke
   * or a Collapsible toggle never serializes the whole document mid-motion
   * (that serialization was the "laggy animation" the host reported); the
   * pending export is FLUSHED before onPublish fires, so publishing always
   * persists the exact final content.
   */
  onChange?: (html: string, info: { markdown: string }) => void;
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
  /** Optional host page title/chrome, rendered AFTER the fixed formatting
      toolbar and BEFORE the editable document (Confluence page order). */
  pageHeader?: ReactNode;
  /** Host page id enables the per-page rich/Markdown mode preference.
      Standalone POC usage (no id) always starts in rich mode. */
  pageId?: string;
  /** Page-level typography (code remains fixed to Consolas). */
  pageFont?: PageFontId;
  onPageFontChange?: (font: PageFontId) => void;
}

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

/* Markdown fence aliases are not necessarily the canonical ids expected by
   the syntax highlighter (```js is the common crash: "Language js is not
   supported"). Normalize ONLY blocks produced by Markdown Mode; the rich
   editor's own input/paste behavior is deliberately not involved. */
const LANGUAGE_IDS = new Map<string, string>();
Object.entries(LOOMY_LANGUAGES).forEach(([id, meta]) => {
  LANGUAGE_IDS.set(id.toLowerCase(), id);
  meta.aliases?.forEach((alias) => LANGUAGE_IDS.set(alias.toLowerCase(), id));
});

function normalizeMarkdownLanguages(blocks: any[]): any[] {
  return blocks.map((block) => {
    const next = { ...block };
    if (next.type === "codeBlock") {
      const raw = String(next.props?.language || "text").trim().toLowerCase();
      next.props = { ...next.props, language: LANGUAGE_IDS.get(raw) || "text" };
    }
    if (Array.isArray(next.children) && next.children.length) {
      next.children = normalizeMarkdownLanguages(next.children);
    }
    return next;
  });
}

export function LoomyEditor(props: LoomyEditorProps) {
  const { initialHtml, onChange, readOnly, onPublish: onPublishProp, onCancel, pageHeader, pageId, pageFont = "inter", onPageFontChange } = props;

  const editor = useCreateBlockNote({
    schema: loomySchema,
    // 0.9.3 (host bug #7): the official syntax-highlighting extension from
    // @blocknote/code-block (MPL-2.0, was already in package.json unused).
    // It wires a bundled Shiki highlighter into every block that declares a
    // language — our codeBlock spec does (createCodeBlockSpec) — so code
    // blocks get per-language token colors IN the edit box. Languages the
    // bundle lacks (go, dart, toml, diff, powershell, dockerfile, matlab,
    // perl) gracefully stay plain.
    extensions: [syntaxHighlighter],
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

  /* Optional Markdown Mode. The preference is per page: a page authored in
     Markdown reopens in Markdown Mode after Publish/reload, while other pages
     keep their own mode. The BlockNote editor stays alive underneath and the
     saved data remains ordinary rendered HTML. */
  const [markdownMode, setMarkdownMode] = useState(() => {
    if (!pageId) return false;
    try { return localStorage.getItem("loomy-editor-mode-v1:" + pageId) === "markdown"; }
    catch { return false; }
  });
  const [markdownText, setMarkdownText] = useState("");
  const markdownTextRef = useRef("");

  useEffect(() => {
    if (!pageId) return;
    try {
      if (markdownMode) localStorage.setItem("loomy-editor-mode-v1:" + pageId, "markdown");
      else localStorage.setItem("loomy-editor-mode-v1:" + pageId, "rich");
    } catch { /* storage unavailable — mode lasts for this edit session only */ }
  }, [markdownMode, pageId]);

  // ---- seed once on mount, via the REAL HTML path --------------------------
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    void (async () => {
      if (initialHtml) {
        const blocks = await editor.tryParseHTMLToBlocks(initialHtml);
        editor.replaceBlocks(editor.document, blocks);
      }
      if (markdownMode) {
        /* Rehydrate the Markdown source before the textarea becomes useful;
           also normalize any legacy code-fence aliases in the saved HTML. */
        const before = editor.document as any[];
        const normalized = normalizeMarkdownLanguages(before);
        if (JSON.stringify(normalized) !== JSON.stringify(before)) {
          editor.replaceBlocks(editor.document, normalized);
        }
        const md = editor.blocksToMarkdownLossy(editor.document);
        markdownTextRef.current = md;
        setMarkdownText(md);
      }
    })();
    // Deliberately runs once per mount — see POC notes in the README.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- autosave chip (demo of Loomy's debounce + chip flow) ----------------
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");

  const [debugView, setDebugView] = useState<DebugView | null>(null);

  // ---- publish toast (demo-only fallback, kept for standalone use) --------
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const demoPublish = () => {
    clearTimeout(toastTimer.current);
    setToast("Published");
    toastTimer.current = setTimeout(() => setToast(null), 2000);
  };
  const onPublishResolved = onPublishProp ?? demoPublish;

  // ---- floating "Add icon" picker (replaces the default emoji picker) ------
  // Opened from the ⋯ menu's Icon item and from the slash menu's Icon item.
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

  /* ---- 0.9.3: DEBOUNCED emission + flush on publish -----------------------
   * 0.9.2 ran the full HTML + Markdown serialization (and a JSON.stringify of
   * the whole document) on EVERY keystroke/toggle — for a big page that is
   * easily 10s of ms of main-thread work per change, which is exactly the
   * "collapsible animation feels very laggy (edit mode)" the host reported
   * (the readOnly/publish side has no emission and was smooth — untouched).
   * Now: the export is debounced 300 ms; the JSON export is GONE from the
   * per-change payload entirely (the debug drawer computes it on demand);
   * and a pending export is flushed BEFORE onPublish fires, so the host's
   * "publish" still persists the exact final content (pageIsEmpty checks
   * on the host side read the flushed body). The chip mirrors the debounce.
   */
  const EMIT_DELAY = 300;
  const emitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const emitPending = useRef(false);
  const markdownTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const markdownPending = useRef(false);
  const modeBusy = useRef(false);

  const emit = useCallback(async () => {
    emitPending.current = false;
    const html = await editor.blocksToHTMLLossy(editor.document);
    // A Markdown converter gap must never kill the HTML autosave.
    let markdown = "";
    try {
      markdown = await editor.blocksToMarkdownLossy(editor.document);
    } catch {
      markdown = "";
    }
    onChange?.(html, { markdown });
    setSaveState("saved");
  }, [editor, onChange]);

  const scheduleEmit = useCallback(() => {
    if (readOnly) return;
    emitPending.current = true;
    setSaveState("saving");
    clearTimeout(emitTimer.current);
    emitTimer.current = setTimeout(() => void emit(), EMIT_DELAY);
  }, [emit, readOnly]);

  /** Publish path: persist any not-yet-emitted edits BEFORE the host's
   *  onPublish runs (it may read the saved body, e.g. the empty-page rule). */
  const flushEmit = useCallback(async () => {
    clearTimeout(emitTimer.current);
    if (!emitPending.current) return;
    await emit();
  }, [emit]);

  const showEditorToast = useCallback((message: string) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  /** Convert the latest Markdown into blocks + the ordinary saved HTML.
      BlockNote's converters are synchronous; replacing the hidden document
      also keeps HTML/JSON export and a later return to rich mode current. */
  const emitMarkdown = useCallback((value: string): boolean => {
    try {
      const blocks = value.trim()
        ? normalizeMarkdownLanguages(editor.tryParseMarkdownToBlocks(value))
        : ([{ type: "paragraph" }] as any);
      editor.replaceBlocks(editor.document, blocks);
      const html = editor.blocksToHTMLLossy(blocks);
      markdownPending.current = false;
      onChange?.(html, { markdown: value });
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("saving");
      return false;
    }
  }, [editor, onChange]);

  const scheduleMarkdownEmit = useCallback((value: string) => {
    markdownTextRef.current = value;
    setMarkdownText(value);
    markdownPending.current = true;
    setSaveState("saving");
    clearTimeout(markdownTimer.current);
    markdownTimer.current = setTimeout(() => {
      emitMarkdown(markdownTextRef.current);
    }, EMIT_DELAY);
  }, [emitMarkdown]);

  const flushMarkdown = useCallback((): boolean => {
    clearTimeout(markdownTimer.current);
    if (!markdownPending.current) return true;
    return emitMarkdown(markdownTextRef.current);
  }, [emitMarkdown]);

  const toggleMarkdownMode = useCallback(() => {
    if (modeBusy.current) return;
    modeBusy.current = true;
    void (async () => {
      try {
        if (markdownMode) {
          if (!flushMarkdown()) {
            showEditorToast("Markdown could not be converted — check the source and try again");
            return;
          }
          setMarkdownMode(false);
          return;
        }
        /* Do not lose a just-typed rich edit when switching modes. */
        await flushEmit();
        /* Also normalize an unchanged document: entering then leaving without
           typing has no pending Markdown emit to do this later. Only codeBlock
           language ids can differ; every other block is preserved. */
        const before = editor.document as any[];
        const normalized = normalizeMarkdownLanguages(before);
        if (JSON.stringify(normalized) !== JSON.stringify(before)) {
          editor.replaceBlocks(editor.document, normalized);
        }
        const md = editor.blocksToMarkdownLossy(editor.document);
        markdownTextRef.current = md;
        markdownPending.current = false;
        setMarkdownText(md);
        setDebugView(null);
        setMarkdownMode(true);
        setSaveState("saved");
      } finally {
        modeBusy.current = false;
      }
    })();
  }, [markdownMode, editor, flushEmit, flushMarkdown, showEditorToast]);

  const openDebug = useCallback((view: DebugView) => {
    if (markdownMode && !flushMarkdown()) {
      showEditorToast("Markdown could not be converted — check the source and try again");
      return;
    }
    setDebugView(view);
  }, [markdownMode, flushMarkdown, showEditorToast]);

  const handleCancelClick = useCallback(() => {
    /* Cancel must never allow a queued Markdown conversion to re-save the
       discarded version after the host restores its snapshot. */
    clearTimeout(markdownTimer.current);
    markdownPending.current = false;
    onCancel?.();
  }, [onCancel]);

  const handleChange = useCallback(() => {
    scheduleEmit();
  }, [scheduleEmit]);

  const handlePublishClick = useCallback(() => {
    void (async () => {
      if (markdownMode) {
        if (!flushMarkdown()) {
          showEditorToast("Markdown could not be converted — check the source and try again");
          return;
        }
      } else {
        await flushEmit();
      }
      onPublishResolved();
    })();
  }, [markdownMode, flushMarkdown, flushEmit, onPublishResolved, showEditorToast]);

  // ---- 0.9.2→0.9.3: our side menu (memoized FC identity!) ------------------
  // The FC handed to SideMenuController MUST be stable: an inline arrow would
  // be a NEW component type on every render, unmounting the whole side menu
  // (and the drag-handle menu's state) on every autosave/state tick.
  // 0.9.3: the separate "+" button is REMOVED (host bug #1) — the drag handle
  // is the ONLY element in the gutter, sits flush with the block edge (no
  // more translateX(15px) content overlap), and its click dropdown gained
  // "Add block above / below" (see LoomyDragHandleMenu).
  const renderSideMenu = useCallback(
    (props: any) => (
      <SideMenu {...props}>
        <DragHandleButton {...props} dragHandleMenu={LoomyDragHandleMenu} />
      </SideMenu>
    ),
    [],
  );

  const rootRef = useRef<HTMLDivElement | null>(null);

  /* ---- 0.9.3: smooth toggle-list animation, one rotation ------------------
   * BlockNote's toggle frame is plain DOM (no React): its click listener
   * flips a local flag, stores it in localStorage (toggle-<id>), and sets
   * aria-expanded; core CSS does the rest —
   *   .bn-toggle-button[aria-expanded=true]      { transform: rotate(90deg) }
   *   .bn-toggle-frame:has(>[aria-expanded=false]) .bn-block-group { display:none }
   * The 0.9.2 close path animated the chevron with WAAPI *and* let the CSS
   * transition re-run when BN flipped the attribute afterwards → the icon
   * visibly spun TWICE, finishing before the text collapsed.
   *
   * Now ONE synchronized motion per direction:
   *  • OPEN  — BN's own click runs; the attribute flip rotates the chevron
   *    via the CSS transition (single rotation) and our bubble handler
   *    animates the group's height 1px → H in the same 320 ms.
   *  • CLOSE — intercepted in CAPTURE: we flip the attribute ourselves (CSS
   *    rotates the chevron exactly once), keep the group visible despite
   *    the :has(...) display:none rule via an inline override, animate its
   *    height H → 0, and only THEN re-dispatch the real click so BN's
   *    internal flag + localStorage flag land on the state the DOM shows.
   * The publish/readOnly side (PageView) animates <details> independently
   * and is untouched.
   */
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
      if (h < 2 || typeof hit.group.animate !== "function") return; // native flip is fine

      // closing: rotate + collapse together, flip BN's state at the end
      e.preventDefault();
      e.stopImmediatePropagation();
      animating.add(hit.btn);
      hit.btn.setAttribute("aria-expanded", "false"); // CSS transition rotates ONCE
      hit.group.style.display = "block"; // override BN's :has display:none while animating
      hit.group.style.overflow = "hidden";
      const anim = hit.group.animate(
        [{ height: `${Math.round(h)}px` }, { height: "0px" }],
        { duration: MS, easing: EASE },
      );
      const finish = () => {
        hit.group.style.overflow = "";
        hit.group.style.display = ""; // BN's CSS hide takes over seamlessly
        animating.delete(hit.btn);
        redispatching = true;
        try {
          hit.btn.click(); // BN flips its flag + localStorage to match the DOM
        } finally {
          redispatching = false;
        }
      };
      anim.onfinish = finish;
      anim.oncancel = finish;
    };

    const onBubble = (e: Event) => {
      if (redispatching || reduce) return;
      const hit = frameOf(e.target);
      if (!hit || animating.has(hit.btn)) return;
      // BN's click listener already ran (target phase) — if the toggle is now
      // open, grow its (freshly rendered) group from 1px to full height.
      if (hit.btn.getAttribute("aria-expanded") !== "true") return;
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
        anim.onfinish = anim.oncancel = () => {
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

  /* ---- 0.9.3 (host bug #6): Enter on an EMPTY child exits the toggle -----
   * Notion-style: typing inside a toggle's indented content, then pressing
   * Enter twice, drops the cursor back to the normal (left) position — the
   * first Enter creates a new empty child; the second, on that empty child,
   * unnests it out of the toggle. Captured BEFORE ProseMirror's keymap so
   * the default "keep adding empty children" never wins.
   */
  useEffect(() => {
    if (readOnly) return;
    const root = rootRef.current;
    if (!root) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.isComposing) return;
      /* pageHeader lives inside rootRef too: title-edit Enter keys must never
         reach this BlockNote-only shortcut. */
      if (!root.querySelector(".le-content")?.contains(e.target as Node)) return;
      const view = editor.prosemirrorView;
      if (!view) return;
      const { $from, empty } = view.state.selection;
      if (!empty) return;
      const textblock = $from.parent;
      if (!textblock.isTextblock || textblock.content.size !== 0) return;
      /* Direct child of a toggle? BN 0.57's PM tree nests every block in a
       * blockContainer, and children collections in blockGroups:
       *   doc > blockGroup > blockContainer(toggle) > blockGroup > blockContainer(child) > textblock
       * So: the caret block's nearest blockContainer ancestor must sit in a
       * blockGroup whose PARENT container's content node is a toggleListItem. */
      const chain: { type: { name: string }; firstChild?: unknown }[] = [];
      for (let d = 0; d <= $from.depth; d++) chain.push($from.node(d) as never);
      let inToggle = false;
      for (let i = chain.length - 1; i >= 2; i--) {
        if (chain[i].type.name !== "blockContainer") continue;
        const group = chain[i - 1];
        const parentContainer = chain[i - 2];
        if (!group || group.type.name !== "blockGroup") break;
        if (!parentContainer || parentContainer.type.name !== "blockContainer") break;
        const content = parentContainer.firstChild as { type?: { name: string } } | null;
        inToggle = !!content && content.type?.name === "toggleListItem";
        break; // only the caret block's own container counts
      }
      if (!inToggle) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      editor.unnestBlock();
    };

    root.addEventListener("keydown", onKey, true);
    return () => root.removeEventListener("keydown", onKey, true);
  }, [editor, readOnly]);

  const fontStyle = { "--page-font": pageFontFamily(pageFont) } as CSSProperties;

  return (
    <div className={`loomy-editor${readOnly ? " le-readonly" : ""}`} ref={rootRef} style={fontStyle}>
      <Toolbar
        editor={editor}
        saveState={saveState}
        readOnly={readOnly}
        onPublish={handlePublishClick}
        onCancel={onCancel ? handleCancelClick : undefined}
        onOpenIconPicker={openIconPicker}
        onOpenDebug={openDebug}
        markdownMode={markdownMode}
        onToggleMarkdownMode={toggleMarkdownMode}
        pageFont={pageFont}
        onPageFontChange={onPageFontChange}
      />

      {pageHeader}

      {markdownMode ? (
        <div className="le-markdown-shell">
          <textarea
            className="le-markdown-input"
            aria-label="Markdown editor"
            value={markdownText}
            placeholder="# Start writing in Markdown…"
            spellCheck={false}
            autoFocus
            onChange={(e) => scheduleMarkdownEmit(e.target.value)}
          />
        </div>
      ) : (
      <div className="le-content">
        <BlockNoteView
          editor={editor}
          // Loomy's signature: NO floating formatting toolbar — the fixed top
          // toolbar above does it all.
          formattingToolbar={false}
          editable={!readOnly}
          theme="light"
          onChange={handleChange}
          // 0.9.2: the side menu is ours (just the drag handle now) — see the
          // SideMenuController below.
          sideMenu={false}
          // Everything else stays at its default (file panel, table handles,
          // link toolbar); the slash menu is swapped for our extended one.
          slashMenu={false}
        >
          {/* 0.9.2→0.9.3: /table and the toolbar's Table button insert the SAME
              table — 2 rows × 3 columns, empty cells, FIRST ROW IS THE HEADER
              (headerRows: 1 — the header row that 0.9.2's unification lost). */}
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
          {/* 0.9.3: our side menu — the drag handle only; its click dropdown
              carries Delete / Colors / table headers / Add above / below. */}
          <SideMenuController sideMenu={renderSideMenu} />
        </BlockNoteView>
      </div>
      )}

      {iconPicker && (
        <IconPicker
          editor={editor}
          x={iconPicker.x}
          y={iconPicker.y}
          onClose={() => setIconPicker(null)}
        />
      )}

      {debugView && (
        <DebugDrawer
          editor={editor}
          view={debugView}
          onClose={() => setDebugView(null)}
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
 *  button insert the SAME table: 2 rows × 3 columns, empty cells, header row
 *  (first row) ON by default. */
const insertTableItem = (editor: LoomyEditorInstance) => ({
  title: "Table",
  subtext: "2 rows × 3 columns with a header row",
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
