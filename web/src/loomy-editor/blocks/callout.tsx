import { defaultProps } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";

/** The five Loomy callout variants. */
export const CALLOUT_TYPES = ["info", "warn", "ok", "tip", "error"] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];

export const CALLOUT_ICONS: Record<CalloutType, string> = {
  info: "info",
  warn: "warning",
  ok: "check_circle",
  tip: "lightbulb",
  error: "error",
};

/**
 * Custom Callout block — Loomy's tinted panel (no border, icon left, editable
 * rich text inside). Clicking the icon cycles through the five variants.
 *
 * BlockNote 0.57 ships no built-in `alert` block in the default schema
 * (verified: default blockSpecs are audio, bulletListItem, checkListItem,
 * codeBlock, divider, file, heading, image, numberedListItem, paragraph,
 * quote, table, toggleListItem, video) — so the callout is a custom block
 * built on the free Custom Blocks API.
 */
export const createLoomyCallout = createReactBlockSpec(
  {
    type: "loomyCallout",
    propSchema: {
      textAlignment: defaultProps.textAlignment,
      textColor: defaultProps.textColor,
      type: {
        default: "info",
        values: CALLOUT_TYPES,
      },
    },
    content: "inline",
  },
  {
    render: (props) => {
      const t = props.block.props.type as CalloutType;
      // Clicking the icon cycles: info → warn → ok → tip → error → info …
      const cycle = () => {
        const next = CALLOUT_TYPES[(CALLOUT_TYPES.indexOf(t) + 1) % CALLOUT_TYPES.length];
        props.editor.updateBlock(props.block, {
          type: "loomyCallout",
          props: { type: next },
        });
        props.editor.focus();
      };
      return (
        <div className={`le-callout ${t}`}>
          <div
            className="le-callout-icon"
            contentEditable={false}
            title="Click to change callout type"
            onMouseDown={(e) => e.preventDefault()}
            onClick={cycle}
          >
            <span className="msr">{CALLOUT_ICONS[t]}</span>
          </div>
          {/* Rich text field */}
          <div className="le-callout-content" ref={props.contentRef} />
        </div>
      );
    },
    toExternalHTML: (props) => (
      <div className={`callout callout-${props.block.props.type}`} data-callout-type={props.block.props.type}>
        <div ref={props.contentRef} />
      </div>
    ),
    parse: (el) => {
      const type = el.getAttribute?.("data-callout-type");
      if (type && (CALLOUT_TYPES as readonly string[]).includes(type)) {
        return { type: type as CalloutType };
      }
      return undefined;
    },
  },
);
