/* ==========================================================
   contentSaver.ts — how a note's content gets to the backend (0.43.0).

   The editor reports its whole document a moment after each change. This module turns
   those reports into API saves that are safe to repeat and to interrupt:

   • DEBOUNCED   — a save goes out 700 ms after the last report, not on every one;
   • SERIALISED  — one save in flight per page; reports that arrive meanwhile are
                   coalesced into the newest one (only the latest document matters);
   • VERSIONED   — every save says which version it started from (optimistic
                   concurrency). If the stored version moved on, the user is told once
                   and the save is retried on top of the current version;
   • FLUSHABLE   — Publish, Cancel, leaving the page, deleting it and opening it again
                   all wait for pending edits first (`flush`);
   • RECOVERABLE — when the tab is hidden or closed, anything not yet saved is also
                   written, synchronously, to a small recovery slot that the next load
                   of that page applies first (the PDF and diagram pages do the same).

   One saver per page lives at module level, so a save keeps going after the page's
   component has unmounted (switching tabs does not lose the last keystrokes).
   ========================================================== */
import { externalizeBlocksDataUrls, externalizeDataUrls } from '../../lib/attachments';
import { ConflictError, getPageContent, PageGoneError, savePageContent } from '../../lib/contentApi';
import { useDataTick } from '../../lib/dataTick';
import { queryClient } from '../../lib/queryClient';
import { toast } from '../../lib/toast';
import type { PageContent } from '../../types';

/** What the editor reports: the whole document, in the form it is stored. */
export interface Draft { format: 'blocks' | 'md'; data?: unknown[]; md?: string; html: string; text: string }

export const contentQueryKey = (pageId: string) => ['page-content', pageId] as const;
const SAVE_DEBOUNCE_MS = 700;
const slotKey = (pageId: string) => `loomy-content-pending:${pageId}`;

const asContent = (d: Draft, version: number): PageContent => ({
  version, format: d.format, data: d.format === 'blocks' ? d.data ?? [] : null, md: d.format === 'md' ? d.md ?? '' : '', html: d.html, text: d.text,
});
export const draftOf = (c: PageContent): Draft => ({ format: c.format, data: c.data ?? undefined, md: c.md, html: c.html, text: c.text });

class PageSaver {
  private version: number | null = null;
  private pending: Draft | null = null;
  private inFlight: Draft | null = null;
  private timer: number | undefined;
  private running: Promise<void> | null = null;
  private warnedConflict = false;
  private warnedError = false;

  constructor(private readonly id: string) {}

  /** Tell the saver which version the page content was loaded at (ignored while a save is pending or running). */
  seed(version: number) { if (!this.pending && !this.running) this.version = version; }

  /** The newest document not yet saved, if any (the editor's latest report, or the one being written). */
  unsaved(): Draft | null { return this.pending ?? this.inFlight; }

  /** A new report from the editor. */
  push(d: Draft) {
    this.pending = d;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), SAVE_DEBOUNCE_MS);
  }

  /** Forget reports not yet sent (Cancel: the edit session is over). A save already running still finishes. */
  discard() { window.clearTimeout(this.timer); this.pending = null; }

  /** Send everything pending now; resolves when nothing is pending or running. */
  flush(): Promise<void> {
    window.clearTimeout(this.timer);
    if (!this.running) {
      this.running = this.drain().finally(() => {
        this.running = null;
        if (this.pending) this.timer = window.setTimeout(() => void this.flush(), SAVE_DEBOUNCE_MS); // pushed during the last write
      });
    }
    return this.running;
  }

  /** Make `d` the stored document (Cancel restoring the pre-edit version) and wait until it is written. */
  async restore(d: Draft) { this.discard(); this.pending = d; await this.flush(); }

  /** Called when the tab is hidden or closed: park unsaved work where the next load can find it. */
  parkForRecovery() {
    const d = this.unsaved();
    if (!d) return;
    try { localStorage.setItem(slotKey(this.id), JSON.stringify({ base: this.version ?? 0, draft: d })); } catch { /* too large for the slot */ }
  }

  private async drain() {
    while (this.pending) {
      const d = this.pending;
      this.pending = null;
      this.inFlight = d;
      try {
        await this.write(d);
        this.warnedError = false;
      } catch (err) {
        if (err instanceof PageGoneError) { this.inFlight = null; this.pending = null; return; } // the page was deleted: nothing to save
        if (!this.pending) this.pending = d; // keep it: the next report (or flush) tries again
        console.warn('[Loomy] could not save the page', err);
        if (!this.warnedError) { this.warnedError = true; toast('Couldn’t save your changes — they stay on screen and will be retried', 'error'); }
        this.inFlight = null;
        return;
      }
      this.inFlight = null;
    }
  }

  private async write(d: Draft) {
    /* a large data: file that slipped into the document (a pasted image) goes to the blob store, not into the page */
    const data = d.data ? await externalizeBlocksDataUrls(d.data) : undefined;
    const html = await externalizeDataUrls(d.html);
    const send = (base: number) => savePageContent(this.id, { baseVersion: base, format: d.format, data, md: d.md, html, text: d.text });
    let base = this.version;
    if (base === null) base = (queryClient.getQueryData<PageContent>(contentQueryKey(this.id))?.version) ?? (await getPageContent(this.id)).version;
    let res;
    try {
      res = await send(base);
    } catch (err) {
      if (!(err instanceof ConflictError)) throw err;
      if (!this.warnedConflict) {
        this.warnedConflict = true;
        toast('This page was also changed somewhere else — your edits are kept and saved as the latest version', 'warning');
      }
      res = await send(err.current); // last write wins, after the warning
    }
    this.version = res.version;
    queryClient.setQueryData(contentQueryKey(this.id), asContent({ ...d, data, html }, res.version));
    try { localStorage.removeItem(slotKey(this.id)); } catch { /* nothing parked */ }
    useDataTick.getState().bump(); // the record changed too (edited time, minutes to read)
  }
}

const savers = new Map<string, PageSaver>();
export function saverFor(pageId: string): PageSaver {
  let s = savers.get(pageId);
  if (!s) { s = new PageSaver(pageId); savers.set(pageId, s); }
  return s;
}
/** Wait for a page's pending edits (no-op when it has none). */
export const flushSaver = (pageId: string) => savers.get(pageId)?.flush() ?? Promise.resolve();

/* park unsaved work when the tab goes away */
const parkAll = () => savers.forEach((s) => s.parkForRecovery());
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', parkAll);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') parkAll(); });
}

/** Load a page's content for the UI: edits still waiting in this window are saved first, then work parked by a closed tab is applied. */
export async function fetchContent(pageId: string): Promise<PageContent> {
  await flushSaver(pageId);
  try {
    const raw = localStorage.getItem(slotKey(pageId));
    if (raw) {
      localStorage.removeItem(slotKey(pageId));
      const { base, draft } = JSON.parse(raw) as { base: number; draft: Draft };
      const s = saverFor(pageId);
      s.seed(base);
      await s.restore(draft);
    }
  } catch (err) { console.warn('[Loomy] could not apply parked edits', err); }
  return getPageContent(pageId);
}