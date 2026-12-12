/* ============================================================
   ColorPicker.tsx — THE shared color picker UI.

   One component, used by ALL three color surfaces so they can
   never drift apart again (Bug 6):
     • the toolbar's "Text & background color" panel (selection marks),
     • the drag-handle side menu's "Colors" item (block-level colors),
     • the "More formatting" panel if it ever grows one.

   The palettes are the nine core color names BlockNote's free core
   knows natively (same names its CSS / HTML export use) + "default".
   The markup keeps the toolbar's original classes (.le-color-grid /
   .le-cswatch / .le-chip) so all existing CSS applies unchanged.
   ============================================================ */

export const TEXT_COLORS = [
  { name: "gray", hex: "#9b9a97" },
  { name: "brown", hex: "#64473a" },
  { name: "red", hex: "#e03e3e" },
  { name: "orange", hex: "#d9730d" },
  { name: "yellow", hex: "#dfab01" },
  { name: "green", hex: "#4d6461" },
  { name: "blue", hex: "#0b6e99" },
  { name: "purple", hex: "#6940a5" },
  { name: "pink", hex: "#ad1a72" },
] as const;

export const BG_COLORS = [
  { name: "gray", hex: "#ebeced" },
  { name: "brown", hex: "#e9e5e3" },
  { name: "red", hex: "#fbe4e4" },
  { name: "orange", hex: "#f6e9d9" },
  { name: "yellow", hex: "#fbf3db" },
  { name: "green", hex: "#ddedea" },
  { name: "blue", hex: "#ddebf1" },
  { name: "purple", hex: "#eae4f2" },
  { name: "pink", hex: "#f4dfeb" },
] as const;

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Hex for a palette name (used by the toolbar's "A" underline bar). */
export const hexOf = (
  palette: readonly { name: string; hex: string }[],
  name: string,
) => palette.find((c) => c.name === name)?.hex;

interface ColorBinding {
  /** The currently applied color name ("default" = none). */
  color: string;
  setColor: (name: string) => void;
}

export interface LoomyColorPickerProps {
  textColor?: ColorBinding;
  background?: ColorBinding;
}

function Swatch({
  name,
  isText,
  active,
  onSelect,
}: {
  name: string;
  isText: boolean;
  active: boolean;
  onSelect: (name: string) => void;
}) {
  const palette = isText ? TEXT_COLORS : BG_COLORS;
  const hex = name === "default" ? undefined : hexOf(palette, name);
  return (
    <button
      type="button"
      className={`le-cswatch${active ? " on" : ""}`}
      data-tip={name === "default"
        ? isText ? "Default text" : "No background"
        : isText ? `${cap(name)} text` : `${cap(name)} background`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(name)}
    >
      {isText
        ? <span className="le-chip none" style={hex ? { color: hex } : undefined}>A</span>
        : <span className="le-chip bg" style={hex ? { background: hex } : undefined} />}
    </button>
  );
}

function Section({
  kind,
  binding,
}: {
  kind: "textColor" | "backgroundColor";
  binding: ColorBinding;
}) {
  const isText = kind === "textColor";
  const palette = isText ? TEXT_COLORS : BG_COLORS;
  return (
    <div>
      <div className="le-color-sec">{isText ? "Text color" : "Background color"}</div>
      <div className="le-color-grid">
        <Swatch name="default" isText={isText} active={binding.color === "default"} onSelect={binding.setColor} />
        {palette.map((c) => (
          <Swatch
            key={c.name}
            name={c.name}
            isText={isText}
            active={binding.color === c.name}
            onSelect={binding.setColor}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The shared picker. Each section renders only when a binding is given
 * (e.g. a plain image block has no text colors to offer).
 */
export function LoomyColorPicker({ textColor, background }: LoomyColorPickerProps) {
  if (!textColor && !background) return null;
  return (
    <div className="le-color-picker">
      {textColor && <Section kind="textColor" binding={textColor} />}
      {background && <Section kind="backgroundColor" binding={background} />}
    </div>
  );
}
