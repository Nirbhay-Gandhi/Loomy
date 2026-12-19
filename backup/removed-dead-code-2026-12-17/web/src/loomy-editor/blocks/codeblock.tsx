import { createReactBlockSpec } from "@blocknote/react";

/**
 * Custom Code Block (Bug 1) — registers under the SAME type name as the
 * built-in "codeBlock", replacing its spec in the schema (same trick as
 * blocks/divider.tsx). Why: the built-in spec had no language picker where
 * Loomy needs it — the block's header — and the published view showed a
 * raw "text" label. This spec renders:
 *
 *   • EDIT MODE — a bordered box with a header holding a REAL language
 *     <select> (contentEditable={false}, so ProseMirror ignores it) plus
 *     the editable code area (inline content via contentRef).
 *   • EXPORT — a plain portable <pre><code data-language="…">, exactly
 *     what BlockNote's built-in code block exports, so the published /
 *     view-mode rendering (PageView.decorateBody) can build its .codeblk
 *     shell with the ACTUAL chosen language label (Bug 1, second half).
 *   • IMPORT — claims <pre> elements and recovers the language from
 *     data-language (BlockNote) or the language-xxx class (legacy shells).
 */

export const LOOMY_CODE_LANGUAGES = [
  "text", "typescript", "javascript", "python", "json", "html", "css",
  "sql", "bash", "java", "c", "cpp", "csharp", "go", "rust", "yaml",
  "markdown", "graphql",
] as const;

/** Human label for a language name ("typescript" → "TypeScript", "text" → "Text"). */
export function codeLanguageLabel(lang: string): string {
  const special: Record<string, string> = {
    text: "Text", typescript: "TypeScript", javascript: "JavaScript",
    html: "HTML", css: "CSS", sql: "SQL", bash: "Bash", json: "JSON",
    csharp: "C#", cpp: "C++", go: "Go", yaml: "YAML", graphql: "GraphQL",
    markdown: "Markdown",
  };
  return special[lang] ?? lang.charAt(0).toUpperCase() + lang.slice(1);
}

export const createLoomyCodeBlock = createReactBlockSpec(
  {
    type: "codeBlock",
    propSchema: {
      language: { default: "text", values: LOOMY_CODE_LANGUAGES as unknown as string[] },
    },
    content: "inline",
  },
  {
    render: (props) => {
      const lang = (props.block.props.language as string) || "text";
      return (
        <div className="le-codeblock">
          <div className="le-code-h" contentEditable={false}>
            <select
              className="le-code-lang"
              value={lang}
              title="Code language"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) =>
                props.editor.updateBlock(props.block, {
                  type: "codeBlock",
                  props: { language: e.target.value },
                })
              }
            >
              {LOOMY_CODE_LANGUAGES.map((l) => (
                <option key={l} value={l}>{codeLanguageLabel(l)}</option>
              ))}
            </select>
          </div>
          {/* The editable code area — BlockNote fills this with the inline text */}
          <div className="le-code-body" ref={props.contentRef} />
        </div>
      );
    },
    // Portable export — same shape BlockNote's built-in code block emits.
    toExternalHTML: (props) => (
      <pre>
        <code data-language={(props.block.props.language as string) || "text"} ref={props.contentRef} />
      </pre>
    ),
    parse: (el) => {
      if (el.tagName !== "PRE") return undefined;
      const code = el.querySelector("code");
      const lang =
        el.getAttribute("data-language") ||
        code?.getAttribute("data-language") ||
        code?.className.match(/language-([\w#+-]+)/)?.[1] ||
        "text";
      return { language: (LOOMY_CODE_LANGUAGES as readonly string[]).includes(lang) ? lang : "text" };
    },
  },
);
