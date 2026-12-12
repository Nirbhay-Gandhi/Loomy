import { createReactInlineContentSpec } from "@blocknote/react";
import { iconDataUrl } from "../icons";

/**
 * Custom "Icon" inline content — replaces BlockNote's default emoji picker
 * ("Add icon" instead of "Add emoji").
 *
 * - In-editor render: an <img> with the icon's self-contained SVG data URL,
 *   sized + vertically aligned by `.le-icon` CSS (no webfont needed).
 * - HTML round-trip: exports as `<img class="le-icon" data-icon="name">`,
 *   which `parse` claims back — so icons survive save → reload → re-edit.
 * - Each icon is ~450 bytes of SVG, i.e. nothing like the heavy base64
 *   photo/PDF/video data-URL problem flagged in the media-embedding
 *   discussion.
 *
 * NOTE: unlike `createReactBlockSpec`, `createReactInlineContentSpec` returns
 * the spec itself (not a factory), hence the plain export below.
 */
export const loomyIcon = createReactInlineContentSpec(
  {
    type: "le-icon",
    propSchema: {
      name: { default: "star" },
    },
    content: "none",
  },
  {
    render: ({ inlineContent }) => {
      const name = inlineContent.props.name;
      return (
        <img
          className="le-icon"
          src={iconDataUrl(name)}
          alt={name}
          draggable={false}
        />
      );
    },
    toExternalHTML: ({ inlineContent }) => {
      const name = inlineContent.props.name;
      return (
        <img
          className="le-icon"
          data-icon={name}
          src={iconDataUrl(name)}
          alt={name}
        />
      );
    },
    parse: (el) => {
      if (el.tagName === "IMG" && el.classList.contains("le-icon")) {
        const name = el.getAttribute("data-icon");
        if (name) return { name };
      }
      return undefined;
    },
  },
);