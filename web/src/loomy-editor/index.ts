/**
 * Loomy editor — BlockNote POC component.
 *
 * Self-contained folder: copy `src/loomy-editor/` into the real app.
 * Only npm dependencies (@blocknote/* + react); all styles live in
 * loomy-editor.css, 100% scoped under `.loomy-editor`.
 */
export { LoomyEditor } from "./LoomyEditor";
export type { LoomyEditorProps } from "./LoomyEditor";
export { loomySchema } from "./schema";
export type { LoomyEditorInstance } from "./schema";
