/* ============================================================
   PageView.tsx — one page open in a tab.
   Compact chrome: no breadcrumbs or headline rule. Notes show a
   title plus Edit and the shared ⋯ menu; app pages delegate their
   entire header to AppView's embed strip.

   • view mode — the saved body (HTML from the mock store) with
     .copy-code buttons and checklist toggles handled by ONE
     delegated click handler (same classes the prototype's global
     handler dealt with). Saved by the loomy-editor since 0.9.0,
     the body is BlockNote's external HTML; decorateBody() gives
     it back the prototype's code-block shell and table class at
     render time (never saved — the stored body stays portable).
   • edit mode — the body IS the BlockNote editor (src/loomy-editor,
     integrated 0.9.0 from the standalone POC verbatim): its sticky
     toolbar comes first, then the editable title, then the document.
     Every edit exports HTML through onChange and autosaves to the
     store, exactly like the title rename flow; the editor's own
     save chip mirrors the debounce. Publish exits edit mode (or
     discards the page when nothing was ever typed — the
     "no empty pages" rule).

   Micro-app pages (ty 'app') render the registered entry URL in a
   sandboxed iframe via AppView (0.10.0) — the design doc §4.5
   contract; their "edit" is the registration modal, not BlockNote.
   ============================================================ */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { PAGES, readMinutes } from '../../lib/mockData';
import { deletePage, renamePage, savePageBody, pageIsEmpty } from '../../lib/mockApi';
import { toast } from '../../lib/toast';
import type { TreeNode, Workspace } from '../../types';
import { useTabs } from '../tabs/store';
import { discardPageIfEmpty } from './queries';
import { AppView } from './AppView';
import { PdfPageView } from './PdfPageView';
import { PageActionsMenu, standardPageMenuItems } from './PageActionsMenu';
import { LoomyEditor } from '../../loomy-editor';
import { highlightCodeBlocks } from '../../lib/codeHighlight';
import { getPageFont, pageFontFamily, savePageFont, type PageFontId } from '../../lib/pageFonts';

interface Props {
  ws: Workspace;
  wsId: string;
  pageId: string;
  tree: TreeNode[];
}

/** Clipboard with the prototype's execCommand fallback. Reports the real
    outcome so Copy never claims success when permission was denied. */
async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = s;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* clipboard denied */ }
    ta.remove();
    return ok;
  }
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
 *   • <p>￼</p>            — BN exports EMPTY paragraphs with a U+FFFC object
 *                           placeholder → shown literally as “￼”. Becomes a
 *                           real empty line (<br>); stray ￼ chars stripped.
 *   • <pre data-language>  — the attribute broke the old `<pre><code` regex,
 *                           so code blocks fell through to the INLINE .doc
 *                           code style (“inline code” bug). Now wrapped in the
 *                           prototype's .codeblk shell (header + Copy).
 *   • <table>             — the old code force-classed it .dtable (width:100%
 *                           + hidden outer border), which discarded the
 *                           exported <colgroup> widths. Now BN tables get
 *                           the editor's own table design via CSS, colgroup
 *                           widths intact.
 *   • <li><details open>  — BN's toggle list ALWAYS exports `open` (its
 *                           collapsed state is editor-UI state, not content),
 *                           so the page rendered expanded with a bullet and a
 *                           misaligned title. Now collapsed by default; CSS
 *                           draws the editor's chevron row, no bullet.
 *                           0.9.2: non-summary children move into a .tgl-body
 *                           clipper so the summary click can animate the
 *                           height (see onBodyClick) — the same 320 ms motion
 *                           as the Collapsible block (host-requested).
 *   • <details><summary><hN> — a toggle HEADING (BN exports it outside any
 *                           list, which the li>details rules never caught in
 *                           0.9.1): now tagged .le-toggle-view, collapsed by
 *                           default, children wrapped in .tgl-body too.
 *   • [data-le-collapsible] — exported with data-collapsed/data-summary; now
 *                           rebuilt as a real <details> that honors the
 *                           collapsed state and toggles natively (animated
 *                           since 0.9.2 — same delegated handler).
 *   • [data-le-tabs]      — the export carries data-active-tab + panes; now
 *                           rebuilt as REAL tabs (header buttons + panes),
 *                           switching handled by the delegated click below.
 *   • <table>             — 0.9.2: wrapped in a .le-tbl-scroll clipper so a
 *                           table NEVER exceeds the page width — wider tables
 *                           scroll horizontally, and the exported <colgroup>
 *                           px widths are honored (table width: auto + fixed
 *                           layout), instead of stretching to 100% and
 *                           distorting the columns (host bug reports #3/#5).
 *
 * Legacy (prototype pageTemplates) bodies are untouched by design: their
 * .codeblk shells are skipped by the parent check, .dtable keeps its own
 * styles (and its tables are NOT wrapped), and they contain no data-le-* /
 * details / ￼ constructs.
 */
function decorateBody(html: string, pagePath: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const root = doc.body;

  /* 1 — empty paragraphs (<p>￼</p>) → real empty lines */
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
    shell.className = 'codeblk';
    const head = doc.createElement('div');
    head.className = 'cb-h';
    const label = doc.createElement('span');
    label.textContent = lang;
    const btn = doc.createElement('button');
    btn.className = 'copy-code';
    btn.type = 'button';
    btn.append(msrIcon(doc, 'content_copy'), doc.createTextNode('Copy'));
    head.append(label, btn);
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
    el.replaceChildren(header, body);            // drops the old inner <div>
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

  /* 7 — shareable section anchors for every heading, including toggle
     headings. IDs derive from text + occurrence, so links are stable across
     renders but the saved BlockNote HTML remains untouched. */
  const usedSlugs = new Map<string, number>();
  const slugify = (text: string): string => {
    const slug = text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug || 'section';
  };
  root.querySelectorAll('h1, h2, h3').forEach((heading) => {
    const base = slugify(heading.textContent ?? '');
    const occurrence = (usedSlugs.get(base) ?? 0) + 1;
    usedSlugs.set(base, occurrence);
    const id = occurrence > 1 ? `${base}-${occurrence}` : base;
    heading.id = id;
    heading.setAttribute('data-heading-id', id);
    const anchor = doc.createElement('a');
    anchor.className = 'heading-anchor';
    anchor.setAttribute('href', `${pagePath}#${id}`);
    anchor.setAttribute('data-heading-url', new URL(`${pagePath}#${id}`, window.location.origin).href);
    anchor.setAttribute('title', 'Copy section link');
    anchor.setAttribute('aria-label', `Copy link to section “${heading.textContent ?? ''}”`);
    anchor.append(msrIcon(doc, 'link'));
    heading.append(anchor);
  });

  let out = root.innerHTML;
  if (out.includes('\uFFFC')) out = out.replace(/\uFFFC/g, ''); // stray placeholders
  return out;
}

export function PageView({ wsId, pageId }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const p = PAGES[pageId];

  const tab = useTabs((s) => s.tabs.find((t) => t.id === pageId));
  const setEditing = useTabs((s) => s.setEditing);
  const setEditSnap = useTabs((s) => s.setEditSnap);
  const setDirty = useTabs((s) => s.setDirty);
  const setSaved = useTabs((s) => s.setSaved);
  const editing = tab?.editing ?? false;
  /* Page-level font: shared by edit + published view, persisted per page. */
  const [pageFont, setPageFont] = useState<PageFontId>(() => getPageFont(pageId));
  const changePageFont = (font: PageFontId) => {
    setPageFont(font);
    savePageFont(pageId, font);
  };
  const pageFontStyle = { '--page-font': pageFontFamily(pageFont) } as CSSProperties;

  /* Per-page viewport preference: default is the embedded panel height,
     "Fill page" stretches the app down to the bottom of the page area.
     Stored as a browser-side UI pref (not page/mock data). */
  const [fillViewport, setFillViewport] = useState(() => {
    try { return localStorage.getItem('loomy-appfill-v1:' + pageId) === '1'; } catch { return false; }
  });
  const toggleFillViewport = () => {
    const next = !fillViewport;
    setFillViewport(next);
    try {
      if (next) localStorage.setItem('loomy-appfill-v1:' + pageId, '1');
      else localStorage.removeItem('loomy-appfill-v1:' + pageId);
    } catch { /* storage unavailable — preference stays session-only */ }
  };

  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const treeTimer = useRef<number | undefined>(undefined);

  /* clean up the debounced sidebar-refresh timer when leaving the page */
  useEffect(() => () => window.clearTimeout(treeTimer.current), []);

  const isNote = p?.ty === 'note';
  const isPdf = p?.ty === 'pdf';

  /* The saved HTML stays plain and portable. Highlight only the rendered
     view DOM, after decorateBody has mounted it (async, language-aware). */
  useEffect(() => {
    if (editing || !isNote || !bodyRef.current) return;
    void highlightCodeBlocks(bodyRef.current).catch(() => {
      /* plain text remains a valid fallback if a language cannot load */
    });
  }, [editing, isNote, pageId, p?.body]);

  /* Deep links to sections: expand toggle/collapsible ancestors and bring the
     target into view. Runs after the decorated headings have mounted. */
  useEffect(() => {
    if (editing || !isNote || !bodyRef.current || !location.hash) return;
    let id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* use the raw hash */ }
    const target = document.getElementById(id);
    if (!target || !bodyRef.current.contains(target)) return;
    let node = target.parentElement;
    while (node && node !== bodyRef.current) {
      if (node.tagName === 'DETAILS') (node as HTMLDetailsElement).open = true;
      node = node.parentElement;
    }
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'start', behavior: 'smooth' });
      target.classList.add('heading-target');
    });
    const timer = window.setTimeout(() => target.classList.remove('heading-target'), 1800);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      target.classList.remove('heading-target');
    };
  }, [location.hash, editing, isNote, pageId, p?.body]);

  /* Only a page's FIRST edit session gets the placeholder. Clicking Edit on
     an existing page always creates editSnap first, even for generated ids. */
  const isFreshEdit = editing && !tab?.editSnap && (p?.t ?? 'Untitled') === 'Untitled';
  const mins = readMinutes(p?.body ?? '');

  /* edit mode → put the title text into the DOM ourselves (React must not
     re-render a contenteditable while the user types — it kills the cursor).
     First session: an actually EMPTY title with a CSS "Page Title" placeholder
     (click/focus hides it). Existing page: title text with the caret at end. */
  useEffect(() => {
    if (editing && titleRef.current) {
      const el = titleRef.current;
      el.textContent = isFreshEdit ? '' : (p?.t ?? 'Untitled');
      const timer = window.setTimeout(() => {
        el.focus();
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(isFreshEdit); // fresh: start of empty title · existing: end
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
      }, 30);
      return () => window.clearTimeout(timer);
    }
    // p.t/isFreshEdit intentionally omitted: the DOM owns text during this session
  }, [editing, pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) {
    /* someone typed a URL with an unknown page id — mock data has no such page */
    return (
      <div className="doc">
        <h1 className="doc-title">Page not found</h1>
        <p>
          No page with id <code>{pageId}</code> exists in the mock data. It will exist once the
          real backend stores pages. Head back to the{' '}
          <a onClick={() => navigate(`/w/${wsId}`)}>workspace home</a>.
        </p>
      </div>
    );
  }

  /** Live rename: update mock data, mark the tab dirty, sync the sidebar (debounced). */
  const onTitleInput = () => {
    const v = (titleRef.current?.textContent ?? '').replace(/\s+/g, ' ').trim();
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
  const onEditorChange = (html: string) => {
    void savePageBody(pageId, html);
    setDirty(pageId, true);
  };

  /**
   * Publish — exits edit mode, like the old EditorBar's Publish. Content
   * autosaved all along, so "publishing" is mostly a mode switch — EXCEPT
   * when nothing was ever typed: an empty page is discarded instead of
   * published, per the "no empty pages" rule.
   */
  const onPublish = () => {
    if (pageIsEmpty(pageId)) {
      /* neighbour tab BEFORE the discard removes this tab from the store */
      const tabs = useTabs.getState().tabs;
      const i = tabs.findIndex((t) => t.id === pageId);
      const next = tabs[i + 1]?.id ?? tabs[i - 1]?.id ?? null;
      void discardPageIfEmpty(pageId); // deletes, drops the tab, toasts
      navigate(next ? `/w/${wsId}/${next}` : `/w/${wsId}`);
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
   *  • a page that existed before this session has a snapshot (taken the
   *    moment Edit was clicked) — restore title + body from it;
   *  • a page created this session and never published (no snapshot) —
   *    cancelling abandons the whole page, content or not.
   */
  const onCancelEdit = () => {
    const snap = tab?.editSnap;
    if (snap) {
      const changed = snap.body !== (p.body ?? '') || snap.t !== p.t;
      if (changed && !window.confirm('Discard the changes made since you started editing?')) return;
      if (changed) {
        void savePageBody(pageId, snap.body);
        void renamePage(pageId, snap.t);
      }
      setEditing(pageId, false); // also drops the snapshot
      setDirty(pageId, false);
      setSaved(pageId, true);
      void qc.invalidateQueries({ queryKey: ['tree', wsId] });
      if (changed) toast('Edits discarded — the page is back to its published version', 'undo');
    } else {
      /* first session of a brand-new page: Cancel = abandon the page */
      if (!pageIsEmpty(pageId) && !window.confirm('Discard this page? Everything typed in it will be lost.')) return;
      const tabs = useTabs.getState().tabs;
      const i = tabs.findIndex((t) => t.id === pageId);
      const next = tabs[i + 1]?.id ?? tabs[i - 1]?.id ?? null;
      void deletePage(pageId);
      useTabs.getState().removeTab(pageId);
      qc.invalidateQueries({ queryKey: ['tree', wsId] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      navigate(next ? `/w/${wsId}/${next}` : `/w/${wsId}`);
      toast('Page discarded', 'undo');
    }
  };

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
    const MS = 320;
    const EASE = 'cubic-bezier(.33, 0, .2, 1)';
    if (!body || reduce || typeof body.animate !== 'function') {
      det.open = opening; // no animation support — flip natively
      return;
    }
    if (opening) {
      det.open = true;
      requestAnimationFrame(() => {
        if (!det.open) return;
        const h = body.getBoundingClientRect().height;
        if (h < 2) return;
        body.style.overflow = 'hidden';
        const a = body.animate([{ height: '0px' }, { height: `${Math.round(h)}px` }], {
          duration: MS,
          easing: EASE,
        });
        const done = () => { body.style.overflow = ''; };
        a.onfinish = done;
        a.oncancel = done;
      });
    } else {
      const h = body.getBoundingClientRect().height;
      if (h < 2) {
        det.open = false;
        return;
      }
      body.style.overflow = 'hidden';
      const a = body.animate([{ height: `${Math.round(h)}px` }, { height: '0px' }], {
        duration: MS,
        easing: EASE,
      });
      a.onfinish = () => { body.style.overflow = ''; det.open = false; };
      a.oncancel = () => { body.style.overflow = ''; };
    }
  };

  const onBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    /* Section anchors COPY the absolute section URL — never navigate or open
       a tab. Handle them before summary toggling so the heading row is calm. */
    const sectionLink = t.closest('.heading-anchor') as HTMLAnchorElement | null;
    if (sectionLink) {
      e.preventDefault();
      if (sectionLink.dataset.copyBusy) return;
      const url = sectionLink.dataset.headingUrl || new URL(sectionLink.getAttribute('href') || '', window.location.origin).href;
      const original = sectionLink.innerHTML;
      sectionLink.dataset.copyBusy = '1';
      void (async () => {
        const ok = await copyText(url);
        if (!ok) {
          sectionLink.innerHTML = original;
          delete sectionLink.dataset.copyBusy;
          toast('Could not copy the section link — clipboard permission was denied', 'error');
          return;
        }
        sectionLink.innerHTML = '<span class="msr">check</span>';
        sectionLink.classList.add('copied');
        toast('Section link copied to clipboard', 'link');
        window.setTimeout(() => {
          if (!sectionLink.isConnected) return;
          sectionLink.innerHTML = original;
          sectionLink.classList.remove('copied');
          delete sectionLink.dataset.copyBusy;
        }, 1600);
      })();
      return;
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
    /* copy-code buttons in code-block headers */
    const cc = t.closest('.copy-code') as HTMLButtonElement | null;
    if (cc) {
      if (cc.dataset.copyBusy) return;
      const code = cc.parentElement?.parentElement?.querySelector('code');
      const original = cc.innerHTML;
      cc.dataset.copyBusy = '1';
      void (async () => {
        const ok = await copyText(code?.innerText ?? '');
        if (!ok) {
          cc.innerHTML = original;
          delete cc.dataset.copyBusy;
          toast('Could not copy code — clipboard permission was denied', 'error');
          return;
        }
        cc.innerHTML = '<span class="msr">check</span>Copied';
        cc.classList.add('copied');
        toast('Code copied to clipboard', 'content_copy');
        window.setTimeout(() => {
          if (!cc.isConnected) return;
          cc.innerHTML = original;
          cc.classList.remove('copied');
          delete cc.dataset.copyBusy;
        }, 1600);
      })();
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
    /* link chips + page cards inside the body → open in the Loomy tab model */
    const link = t.closest('[data-page]') as HTMLElement | null;
    if (link?.dataset.page) {
      e.preventDefault();
      useTabs.getState().ensureOpen(link.dataset.page, wsId);
      navigate(`/w/${wsId}/${link.dataset.page}`);
    }
  };

  /* Notes keep the title plus exactly two actions: Edit and the ⋯ menu.
     Creation/read metadata and all secondary actions live inside that menu. */
  const headline = (
    <div className="doc-headline">
      {editing ? (
        <h1
          className="doc-title"
          ref={titleRef}
          contentEditable
          suppressContentEditableWarning
          onInput={onTitleInput}
          spellCheck={false}
          data-placeholder={isFreshEdit ? 'Page Title' : undefined}
        />
      ) : (
        <h1 className="doc-title">{p.t}</h1>
      )}
      {!editing && (
        <div className="head-acts">
          <button
            className="act-btn primary"
            onClick={() => {
              /* Remember the published version: Cancel restores this snapshot. */
              setEditSnap(pageId, { body: p.body ?? '', t: p.t });
              setEditing(pageId, true);
              setDirty(pageId, true);
            }}
          >
            <span className="msr">edit</span>Edit
          </button>
          <PageActionsMenu
            items={standardPageMenuItems()}
            meta={<span><b>Created by You</b> on {p.when} · {mins} min read</span>}
          />
        </div>
      )}
    </div>
  );

  /* ---------- PDF pages ----------
     No note headline and no breadcrumbs: the PDF reader is the page. */
  if (isPdf) {
    return (
      <div className={'doc pdf-doc' + (fillViewport ? ' pdf-fill' : '')}>
        <PdfPageView
          pageId={pageId}
          page={p}
          pdf={p.pdf!}
          fillViewport={fillViewport}
          onToggleFill={toggleFillViewport}
          wsId={wsId}
        />
      </div>
    );
  }

  /* ---------- micro-app pages ----------
     No note headline and no breadcrumbs: the embed's own header strip is
     the page header (title, Edit, Reload and the shared ⋯ menu). */
  if (!isNote) {
    return (
      <div className={'doc app-doc' + (fillViewport ? ' app-fill' : '')}>
        <AppView
          pageId={pageId}
          page={p}
          fillViewport={fillViewport}
          onToggleFill={toggleFillViewport}
        />
      </div>
    );
  }

  /* ---------- EDIT MODE ----------
     Confluence order: sticky formatting toolbar, then the editable page
     title, then the document. pageHeader is rendered INSIDE LoomyEditor
     between those two regions; the editor's content behavior is unchanged. */
  if (editing) {
    return (
      <LoomyEditor
        pageId={pageId}
        pageFont={pageFont}
        onPageFontChange={changePageFont}
        pageHeader={<div className="doc le-doc-edit">{headline}</div>}
        initialHtml={p.body || ''}
        onChange={onEditorChange}
        onPublish={onPublish}
        onCancel={onCancelEdit}
      />
    );
  }

  /* ---------- VIEW MODE ---------- */
  return (
    <div className="doc" style={pageFontStyle}>
      {headline}
      <div
        ref={bodyRef}
        className="doc-body"
        onClick={onBodyClick}
        dangerouslySetInnerHTML={{ __html: decorateBody(p.body || '', `/w/${wsId}/${pageId}`) }}
      />
    </div>
  );
}
