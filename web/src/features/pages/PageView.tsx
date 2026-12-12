/* ============================================================
   PageView.tsx — one page open in a tab.
   Markup copied from the prototype's renderContent(): crumbs
   above the title, doc-headline (contenteditable title while
   editing), header actions, then the BODY.

   • view mode — the saved body (HTML from the mock store) with
     .copy-code buttons and checklist toggles handled by ONE
     delegated click handler (same classes the prototype's global
     handler dealt with). Saved by the loomy-editor since 0.9.0,
     the body is BlockNote's external HTML; decorateBody() gives
     it back the prototype's code-block shell and table class at
     render time (never saved — the stored body stays portable).
   • edit mode — the body IS the BlockNote editor (src/loomy-editor,
     integrated 0.9.0 from the standalone POC verbatim): its sticky
     toolbar + doc replace the old contenteditable + EditorBar.
     Every edit exports HTML through onChange and autosaves to the
     store, exactly like the title rename flow; the editor's own
     save chip mirrors the debounce. Publish exits edit mode (or
     discards the page when nothing was ever typed — the
     "no empty pages" rule).

   Micro-app pages (ty 'app') render the registered entry URL in a
   sandboxed iframe via AppView (0.10.0) — the design doc §4.5
   contract; their "edit" is the registration modal, not BlockNote.
   ============================================================ */
import { Fragment, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ancestorsOf, htmlToText, PAGES, readMinutes } from '../../lib/mockData';
import { deletePage, renamePage, savePageBody, pageIsEmpty } from '../../lib/mockApi';
import { toast } from '../../lib/toast';
import type { TreeNode, Workspace } from '../../types';
import { useTabs } from '../tabs/store';
import { discardPageIfEmpty } from './queries';
import { AppView } from './AppView';
import { useAppForm } from './appFormStore';
import { LoomyEditor } from '../../loomy-editor';

interface Props {
  ws: Workspace;
  wsId: string;
  pageId: string;
  tree: TreeNode[];
}

/** Clipboard with the prototype's execCommand fallback. */
async function copyText(s: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(s);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = s;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* clipboard denied — give up quietly */ }
    ta.remove();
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
function decorateBody(html: string): string {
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

  let out = root.innerHTML;
  if (out.includes('\uFFFC')) out = out.replace(/\uFFFC/g, ''); // stray placeholders
  return out;
}

export function PageView({ ws, wsId, pageId, tree }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const p = PAGES[pageId];

  const tab = useTabs((s) => s.tabs.find((t) => t.id === pageId));
  const setEditing = useTabs((s) => s.setEditing);
  const setEditSnap = useTabs((s) => s.setEditSnap);
  const setDirty = useTabs((s) => s.setDirty);
  const setSaved = useTabs((s) => s.setSaved);
  const editing = tab?.editing ?? false;
  const openAppSettings = useAppForm((s) => s.openAppSettings);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const treeTimer = useRef<number | undefined>(undefined);

  /* clean up the debounced sidebar-refresh timer when leaving the page */
  useEffect(() => () => window.clearTimeout(treeTimer.current), []);

  /* 0.9.1 — freeze the crumb+title block above the editor: while editing,
     the editor toolbar is sticky (its own design) and must dock BELOW the
     frozen block. The block's height varies (title wraps, empty-page hint
     appears), so it is measured with a ResizeObserver and published as the
     --le-head-h CSS var, which the host CSS offsets .le-toolbar-wrap with. */
  useEffect(() => {
    if (!editing) return;
    const el = document.querySelector('.doc.le-doc-edit');
    const root = document.documentElement;
    if (!el) return;
    const set = () => root.style.setProperty('--le-head-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--le-head-h');
    };
  }, [editing]);

  /* crumbs: workspace → ancestors → current page (prototype ancestorsOf) */
  const anc = ancestorsOf(pageId, tree);
  const isNote = p?.ty === 'note';
  const isNew = pageId.startsWith('p-'); // mock-only: generated ids mark fresh pages
  const mins = readMinutes(p?.body ?? '');
  const bodyEmpty = htmlToText(p?.body ?? '') === '';

  /* edit mode → put the title text into the DOM ourselves (React must not
     re-render a contenteditable while the user types — it kills the cursor).
     Brand-new page: pre-select the whole title so typing replaces it.
     Existing page: caret at the end, like the prototype's #btnEdit. */
  useEffect(() => {
    if (editing && titleRef.current) {
      const el = titleRef.current;
      el.textContent = p?.t ?? 'Untitled';
      setTimeout(() => {
        el.focus();
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(!isNew); // new: select all · existing: caret at end
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
      }, 30);
    }
    // p.t intentionally omitted: the DOM holds the text while editing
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

  const crumbs = (
    <div className="crumbs">
      <span className={'ws-avatar ' + ws.c}><span className="msr">{ws.ic}</span></span>
      <span className="crumb-link" onClick={() => navigate(`/w/${ws.id}`)}>{ws.n}</span>
      {anc.map((a) => (
        <Fragment key={a}>
          <span className="msr sep">chevron_right</span>
          <span className="crumb-link" onClick={() => navigate(`/w/${wsId}/${a}`)}>
            {PAGES[a]?.t}
          </span>
        </Fragment>
      ))}
      <span className="msr sep">chevron_right</span>
      <span className="cur">{p.t}</span>
    </div>
  );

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
        />
      ) : (
        <h1 className="doc-title">{p.t}</h1>
      )}
      <div className="head-meta">
        <span className="head-by">
          <b>Created by You</b> on {p.when}
          {isNote ? ` · ${mins} min read` : ' · Micro-app'}
        </span>
        {!editing && (
          <div className="head-acts">
            {isNote ? (
              <button
                className="act-btn primary"
                onClick={() => {
                  /* 0.9.1 — remember what the page is right now: Cancel's
                     restore target. Content autosaves all along, so this
                     snapshot is only ever read by Cancel. */
                  setEditSnap(pageId, { body: p.body ?? '', t: p.t });
                  setEditing(pageId, true);
                  setDirty(pageId, true);
                }}
              >
                <span className="msr">edit</span>Edit
              </button>
            ) : (
              /* 0.10.0 — app pages don't edit in BlockNote; their "edit" is
                 the registration modal (name / entry URL / hosting / storage) */
              <button
                className="act-btn primary"
                onClick={() => openAppSettings(pageId)}
              >
                <span className="msr">settings</span>App settings
              </button>
            )}
            <button
              className="act-btn ico-only"
              data-tip="Save for later"
              onClick={() => toast('Saved for later — appears in your shortcuts', 'star')}
            >
              <span className="msr">star</span>
            </button>
            <button
              className="act-btn ico-only"
              data-tip="Watch"
              onClick={() => toast("Watching — you'll get notified about comments", 'visibility')}
            >
              <span className="msr">visibility</span>
            </button>
            <button
              className="act-btn ico-only"
              data-tip="Share"
              onClick={() => toast('Share link & permissions — Phase 2', 'share')}
            >
              <span className="msr">share</span>
            </button>
            <button
              className="act-btn ico-only"
              data-tip="Page actions"
              onClick={() => toast('Page actions — export, move, restrictions', 'more_horiz')}
            >
              <span className="msr">more_horiz</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const emptyHint = (
    <p style={{ color: 'var(--text-3)' }}>
      Start writing, or press <span className="kbd">/</span> in a new line for blocks —
      headings, code, callouts, app embeds&hellip;
    </p>
  );

  /* ---------- micro-app pages: the embed view (0.10.0) ----------
     Same shell as a note (crumbs + headline), but the body is the
     registered app: a sandboxed iframe on its own origin, per the
     design doc §4.5 contract (AppView). Never enters BlockNote edit
     mode — the registration modal is the app page's "editor". */
  if (!isNote) {
    return (
      <div className="doc app-doc">
        {crumbs}
        {headline}
        <AppView pageId={pageId} page={p} />
      </div>
    );
  }

  /* ---------- EDIT MODE ----------
     The POC's layout, kept exactly: title block (padded, byline bottom
     border) directly above the full-bleed editor — the editor is a SIBLING
     of .doc (not inside it) so .doc's 32px side padding never double-pads
     the editor's own 32px content padding, and so no .doc content styles
     can leak into the editor's document. The editor brings its own sticky
     toolbar, its own scroll padding (160px bottom) and its own save chip. */
  if (editing) {
    return (
      <>
        <div className="doc le-doc-edit">
          {crumbs}
          {headline}
          {bodyEmpty && emptyHint}
        </div>
        <LoomyEditor
          initialHtml={p.body || ''}
          onChange={onEditorChange}
          onPublish={onPublish}
          onCancel={onCancelEdit}
        />
      </>
    );
  }

  /* ---------- VIEW MODE ---------- */
  return (
    <div className="doc">
      {crumbs}
      {headline}
      {bodyEmpty && emptyHint}
      <div
        className="doc-body"
        onClick={onBodyClick}
        dangerouslySetInnerHTML={{ __html: decorateBody(p.body || '') }}
      />
    </div>
  );
}
