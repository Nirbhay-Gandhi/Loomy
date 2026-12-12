import { useCallback, useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { useEditorChange } from "@blocknote/react";

/**
 * In-document search — Confluence-style: click the search icon, the input
 * expands; every match is highlighted in the page and Enter / Shift+Enter
 * (or the arrow buttons) jump between matches.
 *
 * Implementation: the CSS Custom Highlight API (Chrome 105+, Safari 17.2+,
 * Firefox 140+). We walk the editor's DOM text nodes, build one Range per
 * match and register them as the named highlights `le-search` /
 * `le-search-cur` — no ProseMirror decoration plugin needed, so the
 * document itself is never touched and zero extra DOM is inserted. Browsers
 * without support simply show the count + jumping without the yellow marks.
 */

const ALL_KEY = "le-search";
const CUR_KEY = "le-search-cur";

export interface SearchControlProps {
  editor: BlockNoteEditor<any, any, any>;
  readOnly?: boolean;
}

export function SearchControl({ editor, readOnly }: SearchControlProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(0);
  const [idx, setIdx] = useState(0);
  const rangesRef = useRef<Range[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const qRef = useRef("");
  qRef.current = query;

  // ---- collect matches over the editor DOM ------------------------------
  const recompute = useCallback(() => {
    const q = qRef.current.trim().toLowerCase();
    const ranges: Range[] = [];
    const dom = editor.prosemirrorView?.dom as HTMLElement | undefined;
    if (q && dom && typeof Highlight !== "undefined" && CSS.highlights) {
      const walker = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT);
      const found: { node: Text; start: number }[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = (n as Text).nodeValue?.toLowerCase() ?? "";
        let at = text.indexOf(q);
        while (at !== -1) {
          found.push({ node: n as Text, start: at });
          at = text.indexOf(q, at + q.length);
        }
      }
      for (const f of found) {
        const r = document.createRange();
        r.setStart(f.node, f.start);
        r.setEnd(f.node, f.start + q.length);
        ranges.push(r);
      }
    }
    rangesRef.current = ranges;
    setCount(ranges.length);
    setIdx((i) => Math.min(i, Math.max(0, ranges.length - 1)));
    paint(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // ---- paint highlights + scroll to a match ------------------------------
  const paint = useCallback(
    (active: number) => {
      const highs = typeof Highlight !== "undefined" ? CSS.highlights : undefined;
      if (!highs) return;
      if (!rangesRef.current.length) {
        highs.delete(ALL_KEY);
        highs.delete(CUR_KEY);
        return;
      }
      const all = rangesRef.current.filter((_, i) => i !== active);
      highs.set(ALL_KEY, new Highlight(...all));
      const cur = rangesRef.current[active];
      cur ? highs.set(CUR_KEY, new Highlight(cur)) : highs.delete(CUR_KEY);
      // Bring the active match into view.
      const rect = (cur ?? rangesRef.current[0]).getBoundingClientRect();
      window.scrollTo({
        top: Math.max(0, rect.top + window.scrollY - 120),
        behavior: "smooth",
      });
    },
    [],
  );

  const goTo = useCallback(
    (delta: 1 | -1) => {
      if (!rangesRef.current.length) return;
      setIdx((i) => {
        const n = (i + delta + rangesRef.current.length) % rangesRef.current.length;
        paint(n);
        return n;
      });
    },
    [paint],
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    qRef.current = "";
    rangesRef.current = [];
    setCount(0);
    if (typeof Highlight !== "undefined" && CSS.highlights) {
      CSS.highlights.delete(ALL_KEY);
      CSS.highlights.delete(CUR_KEY);
    }
    editor.focus();
  }, [editor]);

  // Debounced recompute on query change.
  useEffect(() => {
    const t = setTimeout(recompute, 120);
    return () => clearTimeout(t);
  }, [query, recompute]);

  // Re-run after document edits.
  useEditorChange(recompute, editor);

  // Cleanup on unmount.
  useEffect(
    () => () => {
      if (typeof Highlight !== "undefined" && CSS.highlights) {
        CSS.highlights.delete(ALL_KEY);
        CSS.highlights.delete(CUR_KEY);
      }
    },
    [],
  );

  if (readOnly) return null;

  if (!open) {
    return (
      <button
        type="button"
        className="le-tbtn"
        data-tip="Search"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      >
        <span className="msr">search</span>
      </button>
    );
  }

  return (
    <div className="le-search" contentEditable={false}>
      <span className="msr">search</span>
      <input
        ref={inputRef}
        value={query}
        placeholder="Find…"
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (e.key === "Enter") goTo(e.shiftKey ? -1 : 1);
        }}
      />
      <span className="le-search-count">
        {count === 0 ? (query.trim() ? "0 results" : "") : `${idx + 1}/${count}`}
      </span>
      <button type="button" data-tip="Previous match" onMouseDown={(e) => e.preventDefault()} onClick={() => goTo(-1)}>
        <span className="msr">keyboard_arrow_up</span>
      </button>
      <button type="button" data-tip="Next match" onMouseDown={(e) => e.preventDefault()} onClick={() => goTo(1)}>
        <span className="msr">keyboard_arrow_down</span>
      </button>
      <button type="button" data-tip="Close" onMouseDown={(e) => e.preventDefault()} onClick={close}>
        <span className="msr">close</span>
      </button>
    </div>
  );
}
