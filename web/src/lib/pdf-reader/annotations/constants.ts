/* ============================================================
   constants.ts — annotation tool settings and constants.
   Ported from the open-pdf-reader package.
   ============================================================ */
import type { ToolSettings } from '../../../types';

export interface ColorChoice {
  name: string;
  value: string;
}

export interface SizeChoice {
  value: number;
  name: string;
}

export const INK_COLORS: ColorChoice[] = [
  { name: 'Red', value: '#ef4444' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Green', value: '#22c55e' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Graphite', value: '#111827' },
];

export const HIGHLIGHT_COLORS: ColorChoice[] = [
  { name: 'Yellow', value: '#facc15' },
  { name: 'Green', value: '#86efac' },
  { name: 'Sky', value: '#7dd3fc' },
  { name: 'Pink', value: '#f9a8d4' },
  { name: 'Orange', value: '#fdba74' },
];

export const INK_SIZES: SizeChoice[] = [
  { value: 2, name: 'Fine' },
  { value: 4, name: 'Medium' },
  { value: 8, name: 'Bold' },
  { value: 14, name: 'Heavy' },
];

export const HIGHLIGHT_SIZES: SizeChoice[] = [
  { value: 10, name: 'Thin' },
  { value: 18, name: 'Medium' },
  { value: 28, name: 'Wide' },
  { value: 40, name: 'Extra wide' },
];

export const TEXT_SIZES: SizeChoice[] = [
  { value: 12, name: 'Small' },
  { value: 16, name: 'Medium' },
  { value: 22, name: 'Large' },
  { value: 30, name: 'Extra large' },
];

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  ink: { color: '#ef4444', size: 4 },
  highlight: { color: '#facc15', size: 18 },
  text: { color: '#111827', size: 16 },
};

/** Visual opacity for highlighter ink. The same value is used in PDF export. */
export const HIGHLIGHT_OPACITY = 0.38;

/** Text annotation line height, as a multiple of the chosen font size. */
export const TEXT_LINE_HEIGHT = 1.25;

/**
 * Baseline offset inside a CSS line box using DejaVu Sans at line-height 1.25.
 * Kept close to the browser's computed baseline so exported text lines up.
 */
export const TEXT_BASELINE_RATIO = 0.97;

/** Conservative average glyph width used only for coarse hit boxes. */
export const TEXT_HIT_WIDTH_RATIO = 0.62;