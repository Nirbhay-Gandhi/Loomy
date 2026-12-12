import { BlockNoteSchema, createCodeBlockSpec } from "@blocknote/core";
import { createLoomyCallout } from "./blocks/callout";
import { createLoomyCollapsible } from "./blocks/collapsible";
import { createLoomyDivider } from "./blocks/divider";
import { loomyIcon } from "./blocks/icon";
import { LOOMY_LANGUAGES } from "./blocks/languages";
import { createLoomyTabPane, createLoomyTabs } from "./blocks/tabs";

/**
 * The Loomy schema: every default (free MIT core) block plus our custom
 * blocks from the Custom Blocks API.
 *
 * Note: registering `divider` under the same type name replaces the built-in
 * divider spec with our Loomy-styled one (see blocks/divider.tsx).
 *
 * 0.9.2: `codeBlock` is re-registered through BlockNote's own factory with a
 * `supportedLanguages` list — with more than one language, the default spec
 * renders a language <select> in the block header (the "pick a language"
 * dropdown the host asked for). The type name, prop schema, export shape and
 * keyboard shortcuts all remain BlockNote's, so previously saved pages round
 * trip unchanged.
 */
export const loomySchema = BlockNoteSchema.create().extend({
  blockSpecs: {
    codeBlock: createCodeBlockSpec({
      defaultLanguage: "text",
      supportedLanguages: LOOMY_LANGUAGES,
    }),
    loomyCallout: createLoomyCallout(),
    loomyCollapsible: createLoomyCollapsible(),
    loomyTabs: createLoomyTabs(),
    loomyTabPane: createLoomyTabPane(),
    divider: createLoomyDivider(),
  },
  // Custom inline content: the "Icon" picker inserts `le-icon` nodes.
  inlineContentSpecs: {
    "le-icon": loomyIcon,
  },
});

/** Editor type produced by the Loomy schema. */
export type LoomyEditorInstance = typeof loomySchema.BlockNoteEditor;
