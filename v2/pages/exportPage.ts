/*
 * exportPage.ts — "Export" actions of a page's menu (0.23.0).
 * HTML and Markdown download a file; Print opens the browser's print
 * dialog (Save as PDF there). styles/print.css hides the app chrome.
 * The Markdown converter is loaded only when asked for.
 */

import { PAGES } from '../../lib/mockData';
import { toast } from '../../lib/toast';
import { inlineAttachments } from '../../lib/attachments';
import { getPageContent } from '../../lib/contentApi';
import { flushSaver } from '../../contentSaver';

function fileBase(title: string): string {
  return (
    title.trim() ||
    'page'
  )
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'page';
}

export function downloadText(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: `${type};charset=utf-8` }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string,
);

const STYLE = `body{font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif;color:#172b4d;max-width:820px;margin:40px auto;padding:0 24px}
h1,h2,h3{line-height:1.25}pre{background:#f4f5f7;padding:12px 14px;border-radius:6px;overflow:auto}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em}
table{border-collapse:collapse}td,th{border:1px solid #dfe1e6;padding:6px 10px}
img{max-width:100%}blockquote{border-left:3px solid #dfe1e6;margin:0;padding-left:14px;color:#42526e}`;

export async function exportHtml(pageId: string): Promise<void> {
  const p = PAGES[pageId];
  if (!p) return;
  await flushSaver(pageId);
  const body = await inlineAttachments((await getPageContent(pageId)).html);
  const doc =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.t)}</title><style>${STYLE}</style></head><body><h1>${esc(p.t)}</h1>\n${body}\n</body></html>\n`;
  downloadText(`${fileBase(p.t)}.html`, doc, 'text/html');
  toast('Exported as HTML', 'download');
}

export async function exportMarkdown(pageId: string): Promise<void> {
  const p = PAGES[pageId];
  if (!p) return;
  try {
    await flushSaver(pageId);
    const c = await getPageContent(pageId);
    let md: string;
    if (c.format === 'md') {
      md = c.md; // a Markdown page already is Markdown
    } else {
      /* rich page: the saved block document goes straight to Markdown with a headless editor (no HTML parsing) */
      const [{ BlockNoteEditor }, { LoomySchema }] = await Promise.all([
        import('@blocknote/core'),
        import('../../loomy-editor/schema'),
      ]);
      const editor = BlockNoteEditor.create({ schema: LoomySchema });
      md = c.data?.length
        ? await editor.blocksToMarkdownLossy(c.data as never)
        : '';
    }
    downloadText(
      `${fileBase(p.t)}.md`,
      `# ${p.t}\n\n${md.trim()}\n`,
      'text/markdown',
    );
    toast('Exported as Markdown', 'download');
  } catch (err) {
    console.warn('[Loomy] Markdown export failed', err);
    toast("Couldn't export this page as Markdown", 'error');
  }
}

/* Opens the print dialog (choose "Save as PDF" as the destination for a PDF).
 * Before printing: any open menu is closed, every toggle is opened (so their contents print), and the browser's
 * title line shows the page's title; all of it is put back afterwards.
 */
export function printPage(pageId: string): void {
  const closed: HTMLDetailsElement[] = [];
  document
    .querySelectorAll<HTMLDetailsElement>(
      '.doc-body details:not([open])',
    )
    .forEach((d) => {
      d.open = true;
      closed.push(d);
    });

  const title = document.title;
  const p = pageId && PAGES[pageId] || undefined;
  if (p?.t) document.title = p.t;

  const restore = () => {
    closed.forEach((d) => {
      d.open = false;
    });
    document.title = title;
    window.removeEventListener('afterprint', restore);
  };

  window.addEventListener('afterprint', restore);
  // Give React a beat to remove the ... menu that was just clicked, then print.
  window.setTimeout(() => window.print(), 120);
}