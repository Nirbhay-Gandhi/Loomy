/* ============================================================
   pageFonts.ts — per-page typography preference.

   Six system-safe choices (no extra font download). The preference is a
   browser UI setting, not mock page data. Code never uses these families:
   code blocks and inline code stay on Consolas via --mono.
   ============================================================ */

export const PAGE_FONTS = [
  { id: 'inter', label: 'Inter', family: "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: 'arial', label: 'Arial', family: "Arial, Helvetica, sans-serif" },
  { id: 'georgia', label: 'Georgia', family: "Georgia, 'Times New Roman', serif" },
  { id: 'times', label: 'Times New Roman', family: "'Times New Roman', Times, serif" },
  { id: 'verdana', label: 'Verdana', family: "Verdana, Geneva, sans-serif" },
  { id: 'trebuchet', label: 'Trebuchet MS', family: "'Trebuchet MS', 'Segoe UI', sans-serif" },
] as const;

export type PageFontId = (typeof PAGE_FONTS)[number]['id'];

export const DEFAULT_PAGE_FONT: PageFontId = 'inter';

export function pageFontFamily(id: PageFontId): string {
  return PAGE_FONTS.find((font) => font.id === id)?.family ?? PAGE_FONTS[0].family;
}

export function getPageFont(pageId: string): PageFontId {
  try {
    const saved = localStorage.getItem('loomy-page-font-v1:' + pageId);
    return PAGE_FONTS.some((font) => font.id === saved) ? (saved as PageFontId) : DEFAULT_PAGE_FONT;
  } catch {
    return DEFAULT_PAGE_FONT;
  }
}

export function savePageFont(pageId: string, font: PageFontId): void {
  try {
    localStorage.setItem('loomy-page-font-v1:' + pageId, font);
  } catch {
    /* storage unavailable — keep the choice for this session only */
  }
}
