/**
 * languages.ts — the code-block language list for the editor's dropdown.
 *
 * 0.9.2 (host-requested bug fix): while editing, a code block's header had no
 * way to pick a language, so every block stayed on the default "text". The
 * fix uses BlockNote 0.57's own mechanism: the default codeBlock spec accepts
 * `supportedLanguages`, and when it has more than one entry the block renders
 * a native <select> in its header (creating the block and updating the
 * language both go through the real spec — no custom-block override needed,
 * export shape and keyboard shortcuts stay BlockNote's).
 *
 * Keys are what BN stores on the `language` prop and what the exported HTML
 * carries in `data-language`; `name` is what the dropdown shows; `aliases`
 * feed the ``` input rule (typing ```ts picks typescript).
 */

export const LOOMY_LANGUAGES: Record<
  string,
  { name: string; aliases?: string[] }
> = {
  text: { name: "Plain text", aliases: ["txt", "plain"] },
  typescript: { name: "TypeScript", aliases: ["ts"] },
  javascript: { name: "JavaScript", aliases: ["js", "node"] },
  python: { name: "Python", aliases: ["py"] },
  java: { name: "Java" },
  c: { name: "C" },
  cpp: { name: "C++", aliases: ["c++", "cxx"] },
  csharp: { name: "C#", aliases: ["cs", "c#"] },
  go: { name: "Go", aliases: ["golang"] },
  rust: { name: "Rust", aliases: ["rs"] },
  ruby: { name: "Ruby", aliases: ["rb"] },
  php: { name: "PHP" },
  swift: { name: "Swift" },
  kotlin: { name: "Kotlin", aliases: ["kt"] },
  scala: { name: "Scala" },
  dart: { name: "Dart" },
  sql: { name: "SQL", aliases: ["postgres", "mysql"] },
  html: { name: "HTML" },
  css: { name: "CSS", aliases: ["scss", "less"] },
  json: { name: "JSON" },
  yaml: { name: "YAML", aliases: ["yml"] },
  xml: { name: "XML" },
  markdown: { name: "Markdown", aliases: ["md"] },
  bash: { name: "Bash / Shell", aliases: ["sh", "shell", "zsh"] },
  powershell: { name: "PowerShell", aliases: ["ps1"] },
  dockerfile: { name: "Dockerfile", aliases: ["docker"] },
  graphql: { name: "GraphQL", aliases: ["gql"] },
  toml: { name: "TOML", aliases: ["ini"] },
  diff: { name: "Diff / Patch", aliases: ["patch"] },
  r: { name: "R" },
  matlab: { name: "MATLAB" },
  perl: { name: "Perl" },
  lua: { name: "Lua" },
  haskell: { name: "Haskell", aliases: ["hs"] },
  latex: { name: "LaTeX", aliases: ["tex"] },
};
