/* ===================================================
  PageView.tsx — one page open in a tab.
  Header (0.13.0, Confluence-style): the title, then only Edit, the
  last-edit time and a ... menu. No breadcrumbs (the tab's hover card
  shows the path). Then the BODY.

  • view mode — the saved body (HTML from the mock store) with
    .copy-code buttons and checklist toggles handled by ONE
    delegated click handler (same classes the prototype's global
    handler dealt with). Saved by the loomy-editor since 0.9.0,
    the body is BlockNote's external HTML; decorateBody() gives
    it back the prototype's code-block shell and table class at
    render time (never saved — the stored body stays portable).
  • edit mode — the body IS the BlockNote editor (src/loomy-editor,
    integrated 0.9.0 from the standalone POC): its sticky toolbar
    spans the top, the title sits below it (the editor's header slot).
    Every edit exports HTML through onChange and autosaves to the
    store, exactly like the title rename flow; the editor's own
    save chip mirrors the debounce. Publish exits edit mode (or
    discards the page when nothing was ever typed — the
    "no empty pages" rule).

  Micro-app pages (ty 'app') render the registered entry URL in a
  sandboxed iframe via AppView (0.10.0) — the design doc §4.5
  contract; their "edit" is the registration modal, not BlockNote.
  App pages have no page header: AppView's strip is the header.
  =================================================== */
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { editedLabel, htmlToText, PAGES } from '../../lib/mockData';
import { MoreMenu } from '../../components/ui/MoreMenu';
import { deletePage, renamePage, savePageFont, checkPageEmpty } from '../../lib/mockApi';
import { fontStyle } from '../../loomy-editor/fonts';
import { copyText } from '../../lib/clipboard';
import { headingSlug, loomyLink, pageUrl } from '../../lib/links';
import { useShare } from './shareStore';
import { toast } from '../../lib/toast';
import { tabPath, useTabs } from '../tabs/store';
import { PaneFocus } from '../tabs/PaneContext';
import { discardPageIfEmpty } from './queries';
import { exportHtml, exportMarkdown, printPage } from './exportPage';
import { useMovePage } from './moveStore';
import { useTrashUi } from './trashStore';
import { useToggleFavPage } from './favourites';
import { useDataTick } from '../../lib/dataTick';
import { AppView } from './AppView';
import { PageNotFound } from './PageNotFound';
import { contentQueryKey, draftOf, fetchContent, saverFor, type Draft } from './contentSaver';
import type { PageContent } from '../../types';
import { deferAttachmentAttrs, resolveAttachmentsIn } from '../../lib/attachments';
import { PdfView } from '../pdf/PdfView';
import { DiagramView } from '../diagram/DiagramView';
import { TextFileView } from '../textfile/TextFileView';
import { LoomyEditor } from '../../loomy-editor';
import { makeTagHost } from '../../lib/tagSets';

interface Props {
  wsId: string;
  pageId: string;
}

/** A .msr icon inside a DOMParser document. */
function msrIcon(doc: Document, name: string): HTMLSpanElement {
  const s = doc.createElement('span');
  s.className = 'msr';
  s.textContent = name;
  return s;
}

/**
 * Render-time decoration of the saved body for VIEW mode — never saved
 * back (the stored body stays BlockNote's portable external HTML).
 *
 * 0.9.1 — now DOM-based (DOMParser) instead of regex, because BlockNote's
 * export shapes carry attributes the old regexes couldn't see, which was
 * exactly the "structure lost after publish" bug round:
 *
 *   • <p></p>             — BN exports EMPTY paragraphs with a U+FFFC object
 *                          placeholder → shown literally as "￼". Becomes a
 *                          real empty line (<br>); stray chars stripped.
 *   • <pre data-language> — the attribute broke the old `<pre><code` regex,
 *                          so code blocks fell through to the INLINE .doc
 *                          code style ("inline code" bug). Now wrapped in the
 *                          prototype's .codeblk shell (header + Copy).
 *   • <table>             — the old code force-classed it .dtable (width:100%
 *                          + hidden outer border), which discarded the
 *                          exported <colgroup> widths. Now BN tables get
 *                          the editor's own table design via CSS, colgroup
 *                          widths intact.
 *   • <li><details open>  — BN's toggle list ALWAYS exports `open` (its
 *                          collapsed state is editor-UI state, not content),
 *                          so the page rendered expanded with a bullet and a
 *                          misaligned title. Now collapsed by default; CSS
 *                          draws the editor's chevron row, no bullet.
 *                          0.9.2: non-summary children move into a .tgl-body
 *                          clipper so the summary click can animate the
 *                          height (see onBodyClick) — the same 320 ms motion
 *                          as the Collapsible block (host-requested).
 *   • <details><summary><hN> — a toggle HEADING (BN exports it outside any
 *                          list, which the li>details rules never caught in
 *                          0.9.1): now tagged .le-toggle-view, collapsed by
 *                          default, children wrapped in .tgl-body too.
 *   • [data-le-collapsible] — exported with data-collapsed/data-summary; now
 *                          rebuilt as a real <details> that honors the
 *
 *                          collapsed state and toggles natively (animated
 *                          since 0.9.2 — same delegated handler).
 *   • [data-le-tabs]      — the export carries data-active-tab + panes; now
 *                          rebuilt as REAL tabs (header buttons + panes),
 *                          switching handled by the delegated click below.
 *   • <table>             — 0.9.2: wrapped in a .le-tbl-scroll clipper so a
 *                          table NEVER exceeds the page width — wider tables
 *                          scroll horizontally, and the exported <colgroup>
 *                          px widths are honored (table width: auto + fixed
 *                          layout), instead of stretching to 100% and
 *                          distorting the columns (host bug reports #3/#5).
 *
 * Legacy (prototype pageTemplates) bodies are untouched by design: their
 * .codeblk shells are skipped by the parent check, .dtable keeps its own
 * styles (and its tables are NOT wrapped), and they contain no data-le-* /
 * details / constructs.
 */

export function decorateBody(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const root = doc.body;

  /* 1 — empty paragraphs (<p></p>) → real empty lines */
  root.querySelectorAll('p').forEach((p) => {
    if (
      !p.querySelector('*') &&
      p.innerHTML.includes('\uFFFC') &&
      p.textContent && p.textContent.replace(/[\uFFFC\s]/g, '') === ''
    ) {
      p.innerHTML = '<br>';
    }
  });

  /* 2 — BN code blocks → the prototype's .codeblk shell (language label + Copy) */
  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.parentElement?.classList.contains('codeblk')) return; // legacy shell already there
    const code = pre.querySelector('code');
    const lang =
      pre.getAttribute('data-language') ||
      code?.getAttribute('data-language') ||
      code?.className.match(/language-([\w+-]+)/)?.[1] ||
      'text';
    const shell = doc.createElement('div');
    const wantLines = pre.getAttribute('data-line-numbers') === '1';
    const wantTall = pre.getAttribute('data-tall') === '1';
    shell.className = 'codeblk' + (wantLines ? ' ln' : '') + (wantTall ? ' tall' : '');
    const head = doc.createElement('div');
    head.className = 'cb-h';
    const label = doc.createElement('span');
    label.textContent = lang;
    /* the two display options the author saved; readers can flip them (not saved) */
    const opt = (text: string, key: 'ln' | 'tall', on: boolean) => {
      const l = doc.createElement('label');
      l.className = 'cb-opt';
      const i = doc.createElement('input');
      i.type = 'checkbox';
      i.setAttribute('data-cb-opt', key);
      if (on) i.setAttribute('checked', '');
      l.append(i, doc.createTextNode(text));
      return l;
    };
    const btn = doc.createElement('button');
    btn.className = 'copy-code';
    btn.type = 'button';
    btn.append(msrIcon(doc, 'content_copy'), doc.createTextNode('Copy'));
    /* inside a column the options hide behind a « toggle (CSS only, see .cb-tog in workspace.css) */
    const tog = doc.createElement('label');
    tog.className = 'cb-tog';
    tog.title = 'Code options';
    const togIn = doc.createElement('input');
    togIn.type = 'checkbox';
    tog.append(togIn);
    head.append(label, opt('Lines', 'ln', wantLines), opt('Full height', 'tall', wantTall), btn, tog);
    /* the line-number gutter (shown by .codeblk.ln); a plain element before <code>, so colouring the code never touches it */
    const lines = (pre.textContent ?? '').replace(/\n$/, '').split('\n').length;
    const gutter = doc.createElement('span');
    gutter.className = 'cb-ln';
    gutter.setAttribute('aria-hidden', 'true');
    gutter.textContent = Array.from({ length: lines }, (_, k) => String(k + 1)).join('\n');
    pre.prepend(gutter);
    pre.replaceWith(shell);
    shell.append(head, pre);
  });

  /* 3 — BN toggle lists + toggle HEADINGS: strip the always-exported `open`
     (BN's collapse state is editor-UI state, not content) so the page shows
     them COLLAPSED by default, and wrap the children in a .tgl-body
     clipper — one element the delegated click below can animate. */
  const collapseAndWrap = (d: HTMLDetailsElement) => {
    d.removeAttribute('open');
    const bodyEl = doc.createElement('div');
    bodyEl.className = 'tgl-body';
    let moved = false;
    Array.from(d.children).forEach((c) => {
      if (c.tagName === 'SUMMARY') return;
      bodyEl.append(c); // moves the node
      moved = true;
    });
    if (moved) d.append(bodyEl);
  };
  root.querySelectorAll('li > details').forEach((d) => collapseAndWrap(d as HTMLDetailsElement));
  root.querySelectorAll('details:not(.le-collapsible-view) > summary > h1, details:not(.le-collapsible-view) > summary > h2, details:not(.le-collapsible-view) > summary > h3')
    .forEach((h) => {
      const d = h.closest('details');
      if (d && !d.classList.contains('le-collapsible-view')) {
        d.classList.add('le-toggle-view');
        collapseAndWrap(d);
      }
    });

    /** */

/* 4 — loomyCollapsible → a real <details> honoring data-collapsed */
  root.querySelectorAll('[data-le-collapsible]').forEach((el) => {
    const collapsed = el.getAttribute('data-collapsed') !== 'false';
    const summary = el.getAttribute('data-summary') || 'Toggle title';
    const bodyEl = el.querySelector(':scope > .le-collapsible-body');
    const det = doc.createElement('details');
    det.className = 'le-collapsible-view';
    const sum = doc.createElement('summary');
    sum.textContent = summary;
    det.append(sum);
    if (bodyEl) det.append(bodyEl); // moves the node (children preserved)
    if (!collapsed) det.setAttribute('open', '');
    el.replaceWith(det);
  });

  /* 5 — loomyTabs → real tabs: header buttons from the panes' titles,
    data-active from the exported data-active-tab, panes as siblings */
  root.querySelectorAll('[data-le-tabs]').forEach((el) => {
    const panes = Array.from(el.querySelectorAll('.le-tab-pane'));
    if (!panes.length) return;
    let active = parseInt(el.getAttribute('data-active-tab') || '0', 10);
    if (!(active >= 0) || active > panes.length - 1) active = 0;
    const header = doc.createElement('div');
    header.className = 'le-tabs-header';
    panes.forEach((pane, i) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = `le-tab-btn${i === active ? ' on' : ''}`;
      b.setAttribute('data-tab-idx', String(i));
      b.textContent = pane.getAttribute('data-pane-title') || `Tab ${i + 1}`;
      header.append(b);
    });
    const body = doc.createElement('div');
    body.className = 'le-tabs-body';
    body.setAttribute('data-active', String(active));
    panes.forEach((pane) => body.append(pane)); // moves panes out of the export wrapper
    el.replaceChildren(header, body);           // drops the old inner <div>
  });

  /* 6 — BN tables → .le-tbl-scroll clipper (0.9.2): max page width, wider
    tables scroll horizontally, exported colgroup px widths honored.
    Legacy .dtable markup is authored full-width and stays unwrapped.
    0.9.3 (host bug #4 — publish shrinks wide tables): the EDITOR floors
    every column at its 120px cellMinWidth, so a table with added columns
    overflows and scrolls in edit mode — but BN's export only carries <col>
    widths for columns the user RESIZED, so un-resized wide tables collapsed
    back to the page width on publish. Now the decoration mirrors the
    editor: a colgroup is created if missing and every style-less col gets
    width:120px (auto layout — content can still widen a column, exactly
    like the editor's min-width). Tables the user DID resize keep their
    exact px widths via the .le-tbl-fixed class (table-layout: fixed). */
  root.querySelectorAll('table').forEach((tbl) => {
    if (tbl.classList.contains('dtable')) return;
    if (tbl.parentElement?.classList.contains('le-tbl-scroll')) return;
    let colgroup = tbl.querySelector('colgroup');
    const hasExplicit =
      !!colgroup &&
      Array.from(colgroup.children).some((c) => !!(c as HTMLElement).style?.width);
    if (hasExplicit) tbl.classList.add('le-tbl-fixed');
    if (!colgroup) {
      colgroup = doc.createElement('colgroup');
      const colCount = tbl.querySelector('tr')?.children.length ?? 0;
      for (let i = 0; i < colCount; i++) colgroup.append(doc.createElement('col'));
      tbl.prepend(colgroup);
    }
    colgroup.querySelectorAll('col').forEach((c) => {
      if (!(c as HTMLElement).style.width) (c as HTMLElement).style.width = '120px';
    });
    const wrap = doc.createElement('div');
    wrap.className = 'le-tbl-scroll';
    tbl.replaceWith(wrap);
    wrap.append(tbl);
  });

  /* 7 — section anchors (0.20.0): every h1/h2/h3 (toggle headings included) gets an id made
    from its text and a small link button that copies the section's URL. */
  const used = new Set<string>();
  root.querySelectorAll('h1, h2, h3').forEach((h) => {
    const base = headingSlug(h.textContent ?? '');
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    h.id = id;
    const a = doc.createElement('button');
    a.type = 'button';
    a.className = 'h-anchor';
    a.setAttribute('data-anchor', id);
    a.setAttribute('aria-label', 'Copy link to this section');
    a.title = 'Copy link to this section';
    a.append(msrIcon(doc, 'link'));
    h.append(a);
});

let out = root.innerHTML;
if (out.includes('\uFFFC')) out = out.replace(/\uFFFC/g, ''); // stray placeholders
return deferAttachmentAttrs(out); // attachment references wait in data-att-* until resolved (see resolveAttachmentsIn)
}

export function PageView({ wsId, pageId }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toggleFav = useToggleFavPage();
  useDataTick((s) => s.n); // re-render when a favourite changes
  const p = PAGES[pageId];

  /* The page's CONTENT is loaded here, when the page is opened — the record (p) only has the title, type, dates.
    It stays in the query cache for a minute after the page is closed, then it is dropped from memory. */
  const contentQ = useQuery({
    queryKey: contentQueryKey(pageId),
    queryFn: () => fetchContent(pageId),
    enabled: p?.ty === 'note',
    staleTime: 30_000,
    gcTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const saver = saverFor(pageId);
  /* edits typed in the last moments may still be waiting to be saved — they are the newest version of the page */
  const unsaved = saver.unsaved();
  const content: PageContent | undefined = contentQ.data && unsaved
    ? { version: contentQ.data.version, format: unsaved.format, data: unsaved.data ?? null, md: unsaved.md ?? '', html: unsaved.html, text: unsaved.text }
    : contentQ.data;
  useEffect(() => { if (contentQ.data) saver.seed(contentQ.data.version); }, [contentQ.data, saver]);
  const tab = useTabs((s) => s.tabs.find((t) => t.id === pageId));
  const setEditing = useTabs((s) => s.setEditing);
  const setEditSnap = useTabs((s) => s.setEditSnap);
  const setDirty = useTabs((s) => s.setDirty);
  const setSaved = useTabs((s) => s.setSaved);
  const editing = tab?.editing ?? false;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const treeTimer = useRef<number | undefined>(undefined);
  const tagHost = useMemo(() => makeTagHost(wsId, pageId), [wsId, pageId]); // dropdown-tag sets (0.29.0)
  const skipAnchorScroll = useRef(false); // set when WE put the #section in the URL (copy button)

  /* clean up the debounced sidebar-refresh timer when leaving the page */
  useEffect(() => () => window.clearTimeout(treeTimer.current), []);

  /* Colour the code blocks by language once the page is shown (same Shiki highlighter
    and theme as the editor) — Markdown and rich pages alike. Loaded lazily, so pages
    without code never download it. */
  useEffect(() => {
    if (editing || !bodyRef.current) return;
    const root = bodyRef.current;
    let dead = false;
    void import('../../loomy-editor/highlight').then((m) => m.highlightCodeBlocks(root, () => dead));
    resolveAttachmentsIn(root, () => dead); // images / audio / video / files are fetched from the blob store now
    return () => { dead = true; };
  }, [editing, pageId, content?.html, p?.fmt]);

  /* Opening a section link (.../page#heading): scroll to the heading, opening any toggle that holds
    it, and flash it so the eye finds it. Runs when the page is shown and when the hash changes. */
  const { hash: urlHash } = useLocation();
  const paneFocused = useContext(PaneFocus);
  const hash = paneFocused ? urlHash : ''; // the URL's #section belongs to the focused pane
  useEffect(() => {
    if (skipAnchorScroll.current) { skipAnchorScroll.current = false; return; }
    if (editing || !hash || !bodyRef.current) return;
    const id = decodeURIComponent(hash.slice(1));
    const el = Array.from(bodyRef.current.querySelectorAll<HTMLElement>('[id]')).find((x) => x.id === id);
    if (!el) return;


    for (let d = el.closest('details'), d; d = d.parentElement?.closest('details') ?? null) d.open = true;
    el.scrollIntoView({block: 'start', behavior: 'smooth' }); 
    el.classList.add('anchor-flash'); 
    const t = window.setTimeout(() => el.classList.remove('anchor-flash'), 1800);

    return () => window.clearTimeout(t);

}, [editing, hash, pageId, content?.html]);

  /* relative "Edited 5 min ago" stays fresh while the page is open */
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const isNote = p?.ty === 'note';
  const mins = p?.rm ?? 1;
  const bodyEmpty = !!content && content.text.trim() === '';

  /* edit mode → put the title text into the DOM ourselves (React must not
    re-render a contenteditable while the user types — it kills the cursor).
    Untitled page: the title starts EMPTY and unfocused, so the "Page title"
    placeholder shows; it vanishes when the title is clicked (focused).
    Titled page: caret at the end of the title. */
  useEffect(() => {
    if (editing && titleRef.current) {
      const el = titleRef.current;
      const t = (p?.t ?? '').trim();
      const untitled = t === '' || t.toLowerCase() === 'untitled';
      el.textContent = untitled ? '' : t;
      if (untitled) return;
      setTimeout(() => {
        el.focus();
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(false);
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
      }, 30);
    }
    // p.t intentionally omitted: the DOM holds the text while editing
  }, [editing, pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** */

    /* declared above the early return below: a hook after it makes React see "fewer hooks" when the page vanishes (Cancel on a new page) */
  const editSession = useRef(0);

  if (!p) return <PageNotFound wsId={wsId} />; // unknown page id in the URL (0.34.0)

  /** Live rename: update mock data, mark the tab dirty, sync the sidebar (debounced). */
  const onTitleInput = () => {
    const el = titleRef.current;
    const v = (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    // deleting everything can leave a stray <br>; clear it so :empty (the placeholder) applies
    if (el && !el.textContent) el.innerHTML = '';
    void renamePage(pageId, v || 'Untitled');
    setDirty(pageId, true);
    setSaved(pageId, false);
    window.clearTimeout(treeTimer.current);
    treeTimer.current = window.setTimeout(() => {
      void qc.invalidateQueries({ queryKey: ['tree', wsId] });
    }, 500);
  };

  /**
   * Live body autosave — the editor calls this on every change with the
   * exported HTML of the whole document (plus a Markdown export the
   * backend will want later; the mock store keeps the HTML like before).
   * The visual save chip lives INSIDE the editor (its own 400 ms debounce,
   * its own design); here we only persist and mark the tab dirty so the
   * tab strip shows its dot.
   */
  /* The editor sends changes 300 ms after the last keystroke, so a change can
    arrive AFTER Cancel restored the snapshot — which used to save the
    discarded edits (and leave the tab's unsaved dot on). Cancel ends the
    session; late changes from an ended session are ignored. Navigating away
    doesn't end it, so a late change still saves the last keystrokes. */
  const onEditorChange = (session: number, html: string, info: { markdown: string; format: 'rich' | 'markdown'; blocks?: unknown[] }) => {
    if (session !== editSession.current) return;
    const text = htmlToText(html);
    const draft: Draft = info.format === 'markdown'
      ? { format: 'md', md: info.markdown, html, text }
      : { format: 'blocks', data: info.blocks ?? [], html, text };
    saver.push(draft); // debounced, serialised and version-checked (contentSaver.ts)
    setDirty(pageId, true);
  };

  /**
   * Publish — exits edit mode, like the old EditorBar's Publish. Content
   * autosaved all along, so "publishing" is mostly a mode switch — EXCEPT
   * when nothing was ever typed: an empty page is discarded instead of
   * published, per the "no empty pages" rule.
   */
  const onPublish = async () => {
    await saver.flush(); // the last edits are saved before the page is judged and shown
    if (await checkPageEmpty(pageId)) {
      /* neighbour tab BEFORE the discard removes this tab from the store */
      const tabs = useTabs.getState().tabs;
      const i = tabs.findIndex((t) => t.id === pageId);
      const next = tabs[i + 1]?.id ?? tabs[i - 1]?.id ?? null;
      void discardPageIfEmpty(pageId); // deletes, drops the tab, toasts
      navigate(next ? tabPath(wsId, next) : `/w/${wsId}`);
      return;
    }
    setEditing(pageId, false);
    setDirty(pageId, false);
    setSaved(pageId, true);
    void qc.invalidateQueries({ queryKey: ['tree', wsId] });
    toast('Published — the latest version is now live', 'publish');
  };

  /**
   * Cancel (0.9.1) — discard everything typed in THIS edit session and
   * leave edit mode. Two very different situations:
   *
   * • a page that existed before this session has a snapshot (taken the
   *   moment Edit was clicked) — restore title + body from it;
   * • a page created this session and never published (no snapshot) —
   *   cancelling abandons the whole page, content or not.
   */
  const onCancelEdit = async () => {
    const snap = tab?.editSnap;
    if (snap) {
      const changed = (snap.content?.html ?? '') !== (content?.html ?? '') || (snap.content?.md ?? '') !== (content?.md ?? '') || snap.t !== p.t || snap.font !== p.font;
      if (changed && !window.confirm('Discard the changes made since you started editing?')) return;
      editSession.current++; // drop changes still in the editor's 300 ms queue
      saver.discard();       // ...and those waiting for their save
      if (changed) {
        if (snap.content && snap.content.version > 0) {
          /* show the old version at once, then write it back as the newest version */
          qc.setQueryData(contentQueryKey(pageId), { ...snap.content, version: contentQ.data?.version ?? snap.content.version });
          void saver.restore(draftOf(snap.content));
        } else {
          void saver.restore({ format: 'blocks', data: [], html: '', text: '' }); // the page had no content before this session
        }
        void renamePage(pageId, snap.t);
        void savePageFont(pageId, snap.font);
      }
      setEditing(pageId, false); // also drops the snapshot
      setDirty(pageId, false);
      setSaved(pageId, true);
      void qc.invalidateQueries({ queryKey: ['tree', wsId] });
      if (changed) toast('Edits discarded — the page is back to its published version', 'undo');
    } else {
      /* first session of a brand-new page: Cancel = abandon the page */
      if (!(await checkPageEmpty(pageId)) && !window.confirm('Discard this page? Everything typed in it will be lost.')) return;
      editSession.current++;
      saver.discard(); // the page is about to be deleted: nothing more to save
      const tabs = useTabs.getState().tabs;
      const i = tabs.findIndex((t) => t.id === pageId);
      const next = tabs[i + 1]?.id ?? tabs[i - 1]?.id ?? null;
      void deletePage(pageId);
      useTabs.getState().removeTab(pageId);
      qc.invalidateQueries({ queryKey: ['tree', wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(next ? tabPath(wsId, next) : `/w/${wsId}`);
      toast('Page discarded', 'undo');
    }
  };

  /** */
    /** Delegated clicks INSIDE the view-mode body — the interactive bits the
    prototype's one global click handler took care of. */

  /** 0.9.2 — animated open/close for every view-mode <details> (BN toggle
    lists, toggle headings and the Collapsible blocks): the clipper element
    (.tgl-body / .le-collapsible-body) animates its height with WAAPI, then
    the `open` attribute flips — the same 320 ms motion as the editor. */
  const animateDetails = (det: HTMLDetailsElement, opening: boolean) => {
    const body =
      det.querySelector<HTMLElement>(':scope > .tgl-body') ??
      det.querySelector<HTMLElement>(':scope > .le-collapsible-body');
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const MS = 240;
    const EASE = 'cubic-bezier(.2, 0, 0, 1)'; // quick start, soft landing
    if (!body || reduce || typeof body.animate !== 'function') {
      det.open = opening; // no animation support — flip natively
      return;
    }
    body.getAnimations().forEach((a) => a.cancel()); // a second click mid-motion restarts from the current state
    /* Measure with the clipper already clipping: its overflow makes it a block-formatting context, so the
      last child's bottom margin is INSIDE the measured height. Measured unclipped, the margin was left out and the
      block jumped by that much when the animation ended. */
    const run = (from: number, to: number, done: () => void) => {
      body.style.willChange = 'height';
      const a = body.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: MS, easing: EASE });
      const end = () => { body.style.overflow = ''; body.style.willChange = ''; done(); };
      a.onfinish = end;
      a.oncancel = () => { body.style.overflow = ''; body.style.willChange = ''; };
    };
    if (opening) {
      det.open = true;
      body.style.overflow = 'hidden';
      const h = body.scrollHeight;
      if (h < 2) { body.style.overflow = ''; return; }
      run(0, h, () => {});
    } else {
      body.style.overflow = 'hidden';
      const h = body.scrollHeight;
      if (h < 2) { body.style.overflow = ''; det.open = false; return; }
      det.classList.add('closing'); // the chevron turns right away, not when the motion ends
      run(h, 0, () => { det.open = false; det.classList.remove('closing'); });
    }
  };

  const onBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    /* section link button next to a heading → copy the section's URL (before the summary rule:
      toggle headings keep the button inside their summary) */
    const anchorBtn = t.closest('.h-anchor') as HTMLElement | null;
    if (anchorBtn?.dataset.anchor) {
      e.preventDefault();
      e.stopPropagation();
      const id = anchorBtn.dataset.anchor;
      void copyText(pageUrl(wsId, pageId, id)).then(() => toast('Link to this section copied', 'link'));
      skipAnchorScroll.current = true; // the page is already there: don't scroll/open anything
      navigate({ hash: '#' + id }, { replace: true }); // the address bar now shows the same shareable link
      return;
    }
    /* links to Loomy pages / sections stay inside Loomy: open as a tab, or switch to it */
    const anchorEl = t.closest('a[href]') as HTMLAnchorElement | null;
    if (anchorEl && !e.ctrlKey && !e.metaKey && !e.shiftKey && !anchorEl.hasAttribute('download')) {
      const link = loomyLink(anchorEl.href);
      if (link) {
        e.preventDefault();
        navigate(link.path + link.hash);
        return;
      }
    }
    /* animated disclosure toggles (0.9.2): toggle lists, toggle headings,
      collapsibles — before anything else, they own the summary click */
    const sum = t.closest('summary');
    if (sum) {
      const det = sum.closest('details');
      if (det) {
        e.preventDefault();
        animateDetails(det, !det.open);
      }
      return;
    }
    /* "Lines" / "Full height" checkboxes in a code block's corner (readers' own choice, not saved) */
    const opt = t.closest('input[data-cb-opt]') as HTMLInputElement | null;
    if (opt) {
      opt.closest('.codeblk')?.classList.toggle(opt.dataset.cbOpt === 'ln' ? 'ln' : 'tall', opt.checked);
      return;
    }
    /* copy-code buttons in code-block headers */
    const cc = t.closest('.copy-code');
    if (cc) {
      const code = cc.parentElement?.parentElement?.querySelector('code');
      void copyText(code?.innerText ?? '').then(() => toast('Code copied to clipboard', 'content_copy'));
      return;
    }
    /* view-mode tabs (rebuilt by decorateBody) — switch panes */
    const tabBtn = t.closest('.le-tab-btn') as HTMLButtonElement | null;
    if (tabBtn) {
        const tabsEl = tabBtn.closest('[data-le-tabs]');
        const body = tabsEl?.querySelector('.le-tabs-body');
        
        if (tabsEl && body) {
            body.setAttribute('data-active', tabBtn.dataset.tabIdx ?? '0');
            tabsEl.querySelectorAll('.le-tab-btn').forEach((b) => b.classList.toggle('on', b === tabBtn));
        }
        return;
  }

  /* checklist rows saved by the editor (li with a real checkbox input) —
    clicking the ROW toggles the input (clicking the input itself is
    handled natively by the browser; view-mode only, like the prototype) */
  if ((t as HTMLInputElement).type === 'checkbox') return; // native toggle
  const row = t.closest("li:has(> input[type='checkbox'])") as HTMLElement | null;
  if (row) {
    const box = row.querySelector("input[type='checkbox']") as HTMLInputElement | null;
    if (box) box.checked = !box.checked;
    return;
  }
  /* legacy task rows — click toggles the .on class */
  const task = t.closest('[data-task]');
  if (task) {
    task.classList.toggle('on');
    task.querySelector('.cb')?.classList.toggle('on');
    return;
  }
  /* link chips + page cards inside the body → navigate */
  const link = t.closest('[data-page]') as HTMLElement | null;
  if (link?.dataset.page) navigate(`/w/${wsId}/${link.dataset.page}`);
};

const startEditing = () => {
  /* 0.9.1 — remember what the page is right now: Cancel's restore
    target. Content autosaves all along, so this snapshot is only
    ever read by Cancel. */
  setEditSnap(pageId, { content: contentQ.data ?? null, t: p.t, font: p.font });
  setEditing(pageId, true);
  setDirty(pageId, true);
};

/* Header (0.13.0, Confluence-style): title, then only Edit, the last-edit
  time and a ... menu holding everything else. No breadcrumbs: the path
  shows when hovering the page's tab. */
const headline = (
  <div className="doc-headline">
    {editing ? (
      <h1
        className="doc-title"
        ref={titleRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder="Page title"
        onInput={onTitleInput}
        spellCheck={false}
      />
    ) : (
      <h1 className="doc-title">{p.t}</h1>
    )}
    {!editing && (
      <div className="head-acts">
        <button className="act-btn" onClick={startEditing} disabled={!contentQ.data}>
          <span className="msr">edit</span>Edit
        </button>
        <span className="head-upd" title={p.editedAt ? new Date(p.editedAt).toLocaleString() : `Created ${p.when}`}>
          {editedLabel(p)}
        </span>
        <MoreMenu
          entries={[
            { info: [`Created by You on ${p.when}`, `${mins} min read · ${p.fmt === 'md' ? 'Markdown page' : 'Rich text page'}`] },
            'divider',
            { icon: 'star', fill: !!p.fav, label: p.fav ? 'Remove from favourites' : 'Add to favourites', onSelect: () => toggleFav(pageId) },
            { icon: 'link', label: 'Copy link to page', onSelect: () => { void copyText(pageUrl(wsId, pageId)).then(() => toast('Page link copied to clipboard', 'link')); } },
            { icon: 'share', label: 'Share', onSelect: () => useShare.getState().open(pageId) },
            'divider',
            { icon: 'code', label: 'Export as HTML', onSelect: () => exportHtml(pageId) },
            { icon: 'markdown', label: 'Export as Markdown', onSelect: () => { void exportMarkdown(pageId); } },
            { icon: 'print', label: 'Print / Save as PDF', onSelect: () => printPage(pageId) },
            'divider',
            { icon: 'drive_file_move', label: 'Move…', onSelect: () => useMovePage.getState().open(pageId) },
            { icon: 'delete', label: 'Move to trash…', danger: true, onSelect: () => useTrashUi.getState().askDelete(pageId) },
          ]}
        />
      </div>
    )}
  </div>
);

const emptyHint = (
  <p style={{ color: 'var(--text-3)' }}>
    Start writing, or press <span className="kbd">/</span> in a new line for blocks —
    headings, code, callouts, app embeds&hellip;
  </p>
);

/* ------------ micro-app pages: the embed view (0.10.0) ------------
  No page header: the app's own header strip (AppView) is the page
  header (title, Edit, Reload, Full screen, …). The body is the
  registered app: a sandboxed iframe on its own origin, per the
  design doc §4.5 contract (AppView). Never enters BlockNote edit
  mode — the registration modal is the app page's "editor". */
if (p.ty === 'pdf') {
  /* 0.15.0 — PDF pages: the reader's toolbar is the page header (see PdfView) */
  return <PdfView pageId={pageId} page={p} />;
}

if (p.ty === 'file') {
  /* 0.40.0 — text-file pages: a read-only viewer with line numbers, optionally syntax-coloured (see TextFileView) */
  return <TextFileView pageId={pageId} page={p} />;
}

if (p.ty === 'diagram') {
  /* 0.28.0 — diagram pages: the editor's toolbar is the page header (see DiagramView) */
  return <DiagramView pageId={pageId} page={p} />;
}

if (!isNote) {
  return (
    <div className="doc app-doc">
      <AppView pageId={pageId} page={p} />
    </div>
  );
}

/* ------------ EDIT MODE ------------
  Confluence layout (0.13.0): the editor's sticky toolbar spans the top,
  the title sits below it (LoomyEditor's `header` slot), then the
  document. The title block is outside the editor's document, so no .doc
  content styles leak into it. */
if (editing) {
  /* the editor starts from the saved document, so it is only created once the content has arrived */
  if (!content) return <div className="doc le-doc-head">{headline}</div>;
  const session = editSession.current;
  return (
    <LoomyEditor
      header={<div className="doc le-doc-head">{headline}</div>}
      initialBlocks={content.data ?? undefined}
      format={content.format === 'md' ? 'markdown' : 'rich'}
      initialMarkdown={content.md}
      font={p.font}
      tagHost={tagHost}
      onFontChange={(f) => { void savePageFont(pageId, f); setDirty(pageId, true); }}
      onChange={(html, info) => onEditorChange(session, html, info)}
      onPublish={onPublish}
      onCancel={onCancelEdit}
    />
  );
}

/* ------------ VIEW MODE ------------ */
return (
  <div className="doc" style={fontStyle(p.font)}>
    {headline}
    {bodyEmpty && emptyHint}
    <div
      className="doc-body"
      ref={bodyRef}
      onClick={onBodyClick}
      dangerouslySetInnerHTML={{ __html: decorateBody(content?.html || '') }}
    />
  </div>
);
}