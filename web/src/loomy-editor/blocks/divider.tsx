import { createReactBlockSpec } from "@blocknote/react";

/**
 * Custom Divider block (Loomy horizontal rule).
 *
 * We register this spec under the SAME type name ("divider") as the built-in
 * divider, which REPLACES the built-in spec in the schema. That way:
 *  - the default Slash Menu "Divider" item inserts OUR block,
 *  - `parse`/`toExternalHTML` below give us the exact Loomy <hr> round-trip.
 */
export const createLoomyDivider = createReactBlockSpec(
  {
    type: "divider",
    propSchema: {},
    content: "none",
  },
  {
    render: () => <div className="le-hr" />,
    // Export: a plain <hr>, matching Loomy's saved page HTML.
    toExternalHTML: () => <hr />,
    // Import: claim <hr> elements for this block.
    parse: (el) => (el.tagName === "HR" ? {} : undefined),
  },
);
