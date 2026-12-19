import { useEffect, useRef, useState } from "react";
import type { LoomyEditorInstance } from "./schema";

/* ==========================================================================
   DebugDrawer — the debug panel ported from the standalone POC (0.9.3)

   The toolbar's +v → Export submenu opens this right-side window for
   Exported HTML or JSON, showing the CURRENT document with Copy + Export.
   The legacy Markdown drawer view (with import) remains supported by the
   component, while authoring now has a dedicated Markdown Mode instead.

   Content is computed ON DEMAND (when the drawer opens / the Copy or
   Export button is pressed), never on every keystroke — the per-keystroke
   JSON export is what made the editor feel laggy in 0.9.2 (bug #8).
   ========================================================================== */

export type DebugView = "html" | "markdown" | "json";

const msr = (name: string) => <span className="msr">{name}</span>;

const TITLES: Record<DebugView, string> = {
  html: "Exported HTML",
  markdown: "Markdown",
  json: "JSON",
};

const EXT: Record<DebugView, string> = {
  html: "html",
  markdown: "md",
  json: "json",
};

const FILE: Record<DebugView, string> = {
  html: "loomy-page.html",
  markdown: "loomy-page.md",
  json: "loomy-page.json",
};

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function DebugDrawer({
  editor,
  view,
  onClose,
}: {
  editor: LoomyEditorInstance;
  view: DebugView;
  onClose: () => void;
}) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [impText, setImpText] = useState("");
  const [impBusy, setImpBusy] = useState(false);
  const [impMsg, setImpMsg] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /* compute the current export whenever the view changes */
  useEffect(() => {
    let dead = false;
    setLoading(true);
    setContent("");
    void (async () => {
      let out = "";
      try {
        if (view === "html") out = await editor.blocksToHTMLLossy(editor.document);
        else if (view === "markdown")
          out = await editor.blocksToMarkdownLossy(editor.document);
        else out = JSON.stringify(editor.document, null, 2);
      } catch {
        out = "";
      }
      if (!dead) {
        setContent(out);
        setLoading(false);
      }
    })();
    return () => {
      dead = true;
    };
  }, [editor, view]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  /* Escape closes the drawer */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const doCopy = async () => {
    const ok = await copyText(content);
    setCopied(ok);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  const doExport = () => download(FILE[view], content);

  /** Markdown only: replace the whole document with the pasted markdown. */
  const doImport = async () => {
    const md = impText.trim();
    if (!md || impBusy) return;
    setImpBusy(true);
    setImpMsg(null);
    try {
      const blocks = await editor.tryParseMarkdownToBlocks(md);
      editor.replaceBlocks(editor.document, blocks);
      setImpMsg("Imported — the document was replaced.");
      setImpText("");
    } catch {
      setImpMsg("Import failed — the markdown could not be parsed.");
    } finally {
      setImpBusy(false);
    }
  };

  return (
    <div className="le-debug-drawer" contentEditable={false}>
      <div className="le-debug-head">
        <span className="msr le-debug-ico">bug_report</span>
        <span className="le-debug-title">{TITLES[view]}</span>
        <span className="le-debug-sub">current document</span>
        <span className="le-debug-spring" />
        <button
          type="button"
          className="le-debug-act"
          disabled={loading}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void doCopy()}
        >
          {msr(copied ? "check" : "content_copy")}
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className="le-debug-act"
          disabled={loading}
          onMouseDown={(e) => e.preventDefault()}
          onClick={doExport}
        >
          {msr("download")}
          Export .{EXT[view]}
        </button>
        <button
          type="button"
          className="le-debug-act close"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
        >
          {msr("close")}
        </button>
      </div>

      <pre className="le-debug-body">
        {loading ? "…" : content || "(empty document)"}
      </pre>

      {view === "markdown" && (
        <div className="le-debug-import">
          <div className="le-debug-import-head">
            <span className="msr">upload</span>
            Import from markdown
            <span className="le-debug-spring" />
            {impMsg && <span className="le-debug-msg">{impMsg}</span>}
          </div>
          <textarea
            value={impText}
            placeholder={"Paste markdown here, then Import — replaces the whole page."}
            spellCheck={false}
            onChange={(e) => setImpText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void doImport();
            }}
          />
          <div className="le-debug-import-row">
            <span className="le-debug-hint">
              Replaces the entire document · Ctrl+Enter to import
            </span>
            <button
              type="button"
              className="le-debug-import-btn"
              disabled={!impText.trim() || impBusy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void doImport()}
            >
              {msr("input")}
              {impBusy ? "Importing…" : "Import"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
