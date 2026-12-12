import { useLayoutEffect, useRef } from "react";
import { createReactBlockSpec } from "@blocknote/react";

/**
 * Custom Collapsible block (required POC item) — a Confluence-style expand.
 *
 * A layout block (`content: "none"` + `layoutOnly: true`): its own node holds
 * the child blocks, which `renderFrame` places via `slotRef`. The header is
 * `contentEditable={false}` so it never fights the ProseMirror selection:
 *  - chevron button flips the `collapsed` prop via `editor.updateBlock`
 *  - the summary is a controlled `<input>` bound to the `summary` prop
 *  - the body expands/collapses with a MEASURED height animation (see
 *    `pendingToggles` below — a plain CSS transition on the class flip kept
 *    dying, because BlockNote can remount the node view when a prop changes,
 *    and a transition needs the SAME element before and after).
 * Children stay fully editable blocks while open (drag handles included).
 *
 * HTML round-trip: exports as a namespaced
 * `<div data-le-collapsible …>` (BlockNote's built-in toggleListItem also
 * claims <details>, so we keep our own namespace), which `parse` maps back.
 */

/* Height animation: measured start height → measured end height, run with
 * the Web Animations API. The pending toggle is stored in a module-level map
 * keyed by block id (NOT in a ref): if BlockNote remounts the node view on
 * the prop change, the map survives and the NEW instance's layout effect
 * still picks it up and animates. Timestamped so a stale entry (update
 * silently failing) can never animate a later, unrelated commit. */
const COLLAPSE_MS = 320;
const COLLAPSE_EASE = "cubic-bezier(.33, 0, .2, 1)";

const pendingToggles = new Map<string, { open: boolean; from: number; ts: number }>();

export const createLoomyCollapsible = createReactBlockSpec(
  {
    type: "loomyCollapsible",
    propSchema: {
      collapsed: { default: false },
      summary: { default: "Toggle title" },
    },
    content: "none",
    layoutOnly: true,
  },
  {
    // Keyboard: Enter in an empty child ADDS another child ("stay") instead of
    // outdenting it — the default "exit-at-end" would leave the layout block
    // childless, and a childless layout block is removed, i.e. pressing Enter
    // in a fresh Toggle would delete it. Exit via clicking below instead.
    experimental_keyboard: { emptyChildEnter: "stay" },
    renderFrame: (props) => {
      const { block, editor, slotRef } = props;
      const collapsed = !!block.props.collapsed;
      const rootRef = useRef<HTMLDivElement | null>(null);

      const toggleCollapsed = () => {
        const body = rootRef.current?.querySelector<HTMLElement>(".le-collapsible-body");
        const reduce =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (body && !reduce && typeof body.animate === "function") {
          // measure the CURRENT height before the prop flips — this is the
          // animation's start value for the closing direction. `open` records
          // what the toggle DOES: the block is currently `collapsed`, so the
          // toggle opens it when collapsed=true, closes it when false.
          pendingToggles.set(block.id, {
            open: collapsed,
            from: body.getBoundingClientRect().height,
            ts: Date.now(),
          });
        } else {
          pendingToggles.delete(block.id);
        }
        editor.updateBlock(block, { props: { collapsed: !collapsed } });
      };

      // Runs after the commit this toggle caused — BEFORE paint (layout
      // effect), so the collapsed frame never flashes. Works whether
      // BlockNote kept the same DOM or remounted the node view.
      useLayoutEffect(() => {
        const anim = pendingToggles.get(block.id);
        if (!anim) return;
        pendingToggles.delete(block.id);
        if (Date.now() - anim.ts > 500) return; // stale, ignore

        const root = rootRef.current;
        const body = root?.querySelector<HTMLElement>(".le-collapsible-body");
        const chev = root?.querySelector<HTMLElement>(".le-collapsible-chev .msr");
        if (!body) return;

        if (anim.open) {
          const to = body.getBoundingClientRect().height; // final (open) height
          if (to > 1) {
            body.animate(
              [{ height: "0px" }, { height: `${to}px` }],
              { duration: COLLAPSE_MS, easing: COLLAPSE_EASE },
            );
            chev?.animate(
              [{ transform: "rotate(-90deg)" }, { transform: "rotate(0deg)" }],
              { duration: COLLAPSE_MS, easing: COLLAPSE_EASE },
            );
          }
        } else {
          body.animate(
            [{ height: `${Math.max(anim.from, 1)}px` }, { height: "0px" }],
            { duration: COLLAPSE_MS, easing: COLLAPSE_EASE },
          );
          chev?.animate(
            [{ transform: "rotate(0deg)" }, { transform: "rotate(-90deg)" }],
            { duration: COLLAPSE_MS, easing: COLLAPSE_EASE },
          );
        }
      });

      return (
        <div className={`le-collapsible${collapsed ? " le-collapsed" : ""}`} ref={rootRef}>
          <div className="le-collapsible-head" contentEditable={false}>
            <button
              type="button"
              className="le-collapsible-chev"
              data-tip={collapsed ? "Expand" : "Collapse"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleCollapsed}
            >
              {/* ONE glyph, rotated via the animation — no glyph-swap jump */}
              <span className="msr">expand_more</span>
            </button>
            <input
              className="le-collapsible-summary"
              value={block.props.summary}
              placeholder="Toggle title"
              spellCheck={false}
              onChange={(e) => editor.updateBlock(block, { props: { summary: e.target.value } })}
              onKeyDown={(e) => {
                // Enter inside the summary moves the caret into the body
                if (e.key === "Enter") {
                  e.preventDefault();
                  editor.focus();
                }
              }}
            />
          </div>
          {/* Body — the animated clipper (WAAPI height, see above). */}
          <div className="le-collapsible-body">
            <div className="le-collapsible-slot" ref={slotRef} />
          </div>
        </div>
      );
    },
    toExternalHTML: (props) => (
      <div
        className="le-collapsible"
        data-le-collapsible="true"
        data-collapsed={props.block.props.collapsed ? "true" : "false"}
        data-summary={props.block.props.summary}
      >
        <div className="le-collapsible-body" ref={props.childrenRef} />
      </div>
    ),
    parse: (el) => {
      // Namespaced marker so we never collide with BlockNote's built-in
      // toggleListItem, which also claims <details>.
      if (el.getAttribute?.("data-le-collapsible") === "true") {
        return {
          collapsed: el.getAttribute("data-collapsed") === "true",
          summary: el.getAttribute("data-summary") || "Toggle title",
        };
      }
      return undefined;
    },
  },
);
