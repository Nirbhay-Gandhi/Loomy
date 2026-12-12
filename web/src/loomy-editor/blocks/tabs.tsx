import { createReactBlockSpec } from "@blocknote/react";
// Type-only (erased at runtime — no import cycle with schema.ts).
import type { LoomyEditorInstance } from "../schema";

/**
 * TABS EXPERIMENT — Confluence-style tabs built on the 0.57 layout-block API.
 *
 * The old limitation ("custom blocks cannot be nested inside custom blocks",
 * GitHub discussion #2492) does NOT apply to 0.57's layout blocks: a layout
 * block can declare which layout block types it holds via
 * `children: { allow: [...] }`, and those children mark themselves
 * `placeable: "namedOnly"` so they can only appear inside the tab set —
 * the same mechanism the built-in columns blocks use.
 *
 * Structure:
 *   loomyTabs   (layout block, content "none", layoutOnly, children: allow ["loomyTabPane"])
 *   └ loomyTabPane (layout block, content "none", layoutOnly, placeable: "namedOnly")
 *     └ …any regular blocks make up the pane's body…
 *
 * `renderFrame` of the tab set draws the tab header (one button per child
 * pane, reading each pane's `title` prop) and the slot that receives the
 * panes. Only the active pane is shown — purely via CSS, driven by
 * `data-active` on the slot and pre-generated `:nth-child` rules (see
 * loomy-editor.css); no imperative DOM fiddling, so drag-and-drop and
 * editing inside panes keep working through BlockNote's own machinery.
 */
export const createLoomyTabPane = createReactBlockSpec(
  {
    type: "loomyTabPane",
    propSchema: {
      title: { default: "Tab" },
    },
    content: "none",
    layoutOnly: true,
    placeable: "namedOnly",
  },
  {
    renderFrame: (props) => <div className="le-tab-pane" ref={props.slotRef} />,
    toExternalHTML: (props) => (
      <section className="le-tab-pane" data-pane-title={props.block.props.title}>
        <div ref={props.childrenRef} />
      </section>
    ),
    parse: (el) => {
      if (el.tagName === "SECTION" && el.classList.contains("le-tab-pane")) {
        return { title: el.getAttribute("data-pane-title") || "Tab" };
      }
      return undefined;
    },
  },
);

export const createLoomyTabs = createReactBlockSpec(
  {
    type: "loomyTabs",
    propSchema: {
      activeTab: { default: 0 },
    },
    content: "none",
    layoutOnly: true,
    // Only panes may live directly inside a tab set. `dissolve: false` keeps
    // the tab set alive even with a single pane left (a tab set always makes
    // sense, unlike a column list with one column).
    children: { allow: ["loomyTabPane"], dissolve: false },
  },
  {
    renderFrame: (props) => {
      const { block, editor, slotRef } = props;
      const panes = block.children ?? [];
      const active = Math.max(0, Math.min(block.props.activeTab ?? 0, panes.length - 1));

      const activate = (i: number) => {
        editor.updateBlock(block, { props: { activeTab: i } });
        editor.focus();
      };

      const addPane = () => {
        const lastPane = panes[panes.length - 1];
        if (!lastPane) return;
        // The render props type the editor against this block's config only,
        // so widen it to the full Loomy schema for cross-block inserts.
        const fullEditor = editor as unknown as LoomyEditorInstance;
        fullEditor.insertBlocks(
          [
            {
              type: "loomyTabPane" as const,
              props: { title: `Tab ${panes.length + 1}` },
              children: [{ type: "paragraph" as const }],
            },
          ],
          lastPane.id,
          "after",
        );
        // Switch to the new pane once it exists.
        editor.updateBlock(block.id, { props: { activeTab: panes.length } });
        editor.focus();
      };

      return (
        <div className="le-tabs">
          <div className="le-tabs-header" contentEditable={false}>
            {panes.map((pane, i) => (
              <button
                key={pane.id}
                type="button"
                className={`le-tab-btn${i === active ? " on" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => activate(i)}
              >
                {pane.props.title || `Tab ${i + 1}`}
              </button>
            ))}
            <button
              type="button"
              className="le-tab-add"
              data-tip="Add tab"
              onMouseDown={(e) => e.preventDefault()}
              onClick={addPane}
            >
              <span className="msr">add</span>
            </button>
          </div>
          {/* The panes. CSS hides every child except the active one, keyed off
              data-active — see the pre-generated :nth-child rules in the CSS. */}
          <div className="le-tabs-body" data-active={active} ref={slotRef} />
        </div>
      );
    },
    toExternalHTML: (props) => (
      <div className="le-tabs" data-le-tabs="true">
        <div ref={props.childrenRef} />
      </div>
    ),
    parse: (el) => {
      if (el.getAttribute?.("data-le-tabs")) {
        return { activeTab: 0 };
      }
      return undefined;
    },
  },
);
