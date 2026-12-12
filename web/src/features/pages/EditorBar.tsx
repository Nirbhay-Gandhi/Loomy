/* ============================================================
   EditorBar.tsx — the formatting toolbar shown while a note is
   in edit mode. Sits between the tab strip and the document
   scroll area, exactly like the prototype's #editorbar (child
   of .wsmain, BEFORE .ed-scroll).

   The INLINE formats actually work — they run
   document.execCommand() on the body's live selection (the
   same engine every browser ships for contenteditable). The
   buttons swallow mousedown so the selection never leaves the
   body. Block-level inserts (code block, table, callout, image,
   link, the "/"-menu) stay stubbed until the real block editor
   arrives (see the editor roadmap — TipTap/ProseMirror).

   Editor polish in this iteration:
   • every control has a hover LABEL — one floating tooltip for
     the whole bar, positioned from the hovered button's rect
     (a per-button CSS tooltip would be CLIPPED by the toolbar's
     overflow-x, so it lives on .editorbar instead);
   • buttons highlight when the caret sits in text carrying
     that format (selectionchange → queryCommandState), the
     Confluence/Word pattern;
   • H1 / H2 TOGGLE: clicking the heading you're already in
     returns the block to normal text (formatBlock only ever
     SETS a block, so the toggle has to be done by hand).

   Publish / Cancel: content autosaves on every keystroke (same
   model as the title), so both just exit edit mode — EXCEPT when
   nothing was ever typed: an empty page is discarded instead of
   published, per the "no empty pages" rule.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../lib/toast';
import { pageIsEmpty } from '../../lib/mockApi';
import { PAGES } from '../../lib/mockData';
import { discardPageIfEmpty } from './queries';
import { useTabs } from '../tabs/store';

interface Props {
  wsId: string;
  pageId: string;
}

/** Live format state of the selection — drives the button highlights.
    `block` is the queryCommandValue('formatBlock') answer, normalised:
    Chrome answers 'h1', some engines answer '<h1>' → strip the brackets. */
interface FmtState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  block: string;
}

const readFmt = (): FmtState => {
  try {
    return {
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      ul: document.queryCommandState('insertUnorderedList'),
      ol: document.queryCommandState('insertOrderedList'),
      block: (document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, ''),
    };
  } catch {
    /* selection in a state execCommand can't query — keep the old one */
    return { bold: false, italic: false, underline: false, strike: false, ul: false, ol: false, block: '' };
  }
};

export function EditorBar({ wsId, pageId }: Props) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tab = useTabs((s) => s.tabs.find((t) => t.id === pageId));
  const setEditing = useTabs((s) => s.setEditing);
  const setDirty = useTabs((s) => s.setDirty);
  const setSaved = useTabs((s) => s.setSaved);

  /* hover label: ONE floating tooltip for the whole bar */
  const barRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);

  /* live selection state → which buttons read as "on" */
  const [fmt, setFmt] = useState<FmtState>(readFmt);

  /* selectionchange fires whenever the caret moves or the user
     selects text — even when the toolbar has no focus. Only mounted
     while editing, so it costs nothing in view mode. */
  useEffect(() => {
    const refresh = () => setFmt(readFmt());
    document.addEventListener('selectionchange', refresh);
    refresh();
    return () => document.removeEventListener('selectionchange', refresh);
  }, []);

  if (!tab?.editing || PAGES[pageId]?.ty !== 'note') return null;
  const chipOk = tab.saved;

  /** Inline format command on the body's selection (undo/redo included).
      execCommand fires an input event on the contenteditable, so the
      autosave + save-chip flow runs on its own. Two behaviours layered
      on top:
      • formatBlock TOGGLES — re-clicking H1/H2 (or any block) on a
        block that already carries it falls back to a normal paragraph;
      • the button highlights are refreshed right after the command:
        selectionchange does not always fire when the selection itself
        didn't move (e.g. bolding the word the caret sits in). */
  const exec = (cmd: string, arg?: string) => {
    let a = arg;
    if (cmd === 'formatBlock' && a) {
      const target = a.toLowerCase().replace(/[<>]/g, '');
      /* read the CURRENT block live from the document, not from the
         fmt state — the state lags one render behind, and a fast
         double-click would then toggle with a stale answer */
      const cur = (document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, '');
      if (cur === target) a = '<p>';
    }
    document.execCommand(cmd, false, a);
    window.setTimeout(() => setFmt(readFmt()), 0);
  };

  /** Block-level stubs — waiting for the real block editor (TipTap round). */
  const stub = (what: string) => toast(`${what} — arrives with the real block editor`);

  /** Buttons keep the selection in the body: swallow the mousedown so
      focus never leaves the contenteditable (click still fires). */
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  /** One delegated mouseover for the whole toolbar: whichever
      [data-tip] element the pointer lands on becomes the tooltip
      target — positioned below that button, centred on it. */
  const onOver = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null;
    if (!el || !barRef.current) return setTip(null);
    const host = barRef.current.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setTip({ text: el.dataset.tip ?? '', x: r.left + r.width / 2 - host.left, y: r.bottom - host.top + 6 });
  };

  /** Exit edit mode. Publishing an EMPTY page makes no sense — throw
      the page away, close its tab and land on the neighbour. */
  const finish = async (publishing: boolean) => {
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
    if (publishing) {
      void qc.invalidateQueries({ queryKey: ['tree', wsId] });
      toast('Published — the latest version is now live', 'publish');
    }
  };

  return (
    <div className="editorbar on" ref={barRef}>
      <div className="toolbar" onMouseOver={onOver} onMouseLeave={() => setTip(null)}>
        <button className="tbtn" data-tip="Undo" onMouseDown={keepFocus} onClick={() => exec('undo')}><span className="msr">undo</span></button>
        <button className="tbtn" data-tip="Redo" onMouseDown={keepFocus} onClick={() => exec('redo')}><span className="msr">redo</span></button>
        <span className="tsep" />
        <button className="tb-txt" data-tip="Text block" onClick={() => stub('Block type menu')}>
          Aa <span className="msr">expand_more</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.bold ? ' active' : '')} data-tip="Bold" onMouseDown={keepFocus} onClick={() => exec('bold')}>
          <span className="tb-b">B</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.italic ? ' active' : '')} data-tip="Italic" onMouseDown={keepFocus} onClick={() => exec('italic')}>
          <span className="tb-i">I</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.underline ? ' active' : '')} data-tip="Underline" onMouseDown={keepFocus} onClick={() => exec('underline')}>
          <span className="tb-u">U</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.strike ? ' active' : '')} data-tip="Strikethrough" onMouseDown={keepFocus} onClick={() => exec('strikeThrough')}>
          <span className="tb-s">S</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.block === 'h1' ? ' active' : '')} data-tip="Heading 1" onMouseDown={keepFocus} onClick={() => exec('formatBlock', '<h1>')}>
          <span>H1</span>
        </button>
        <button className={'tbtn tt-b' + (fmt.block === 'h2' ? ' active' : '')} data-tip="Heading 2" onMouseDown={keepFocus} onClick={() => exec('formatBlock', '<h2>')}>
          <span>H2</span>
        </button>
        <span className="tsep" />
        <button className={'tbtn' + (fmt.ul ? ' active' : '')} data-tip="Bulleted list" onMouseDown={keepFocus} onClick={() => exec('insertUnorderedList')}><span className="msr">format_list_bulleted</span></button>
        <button className={'tbtn' + (fmt.ol ? ' active' : '')} data-tip="Numbered list" onMouseDown={keepFocus} onClick={() => exec('insertOrderedList')}><span className="msr">format_list_numbered</span></button>
        <button className="tbtn" data-tip="Checklist" onClick={() => stub('Checklist')}><span className="msr">checklist</span></button>
        <button className="tbtn" data-tip="Code block" onClick={() => stub('Code block')}><span className="msr">code</span></button>
        <button className="tbtn" data-tip="Table" onClick={() => stub('Table')}><span className="msr">table_chart</span></button>
        <button className="tbtn" data-tip="Link" onClick={() => stub('Link')}><span className="msr">link</span></button>
        <button className="tbtn" data-tip="Image" onClick={() => stub('Image')}><span className="msr">image</span></button>
        <button className="tbtn" data-tip="Callout" onClick={() => stub('Callout')}><span className="msr">info</span></button>
        <button className="tbtn" data-tip="Divider" onMouseDown={keepFocus} onClick={() => exec('insertHorizontalRule')}><span className="msr">horizontal_rule</span></button>
        <span className="slash-hint">Type <span className="kbd">/</span> for blocks</span>
        <div className="tb-right">
          <span className={'save-chip' + (chipOk ? ' ok' : '')}>
            <span className="msr">check_circle</span>
            <span>{chipOk ? 'All changes saved' : 'Saving…'}</span>
          </span>
          <button className="btn-ghost" onClick={() => void finish(false)}>
            <span className="msr">close</span>Cancel
          </button>
          <button className="btn-publish" onClick={() => void finish(true)}>
            <span className="msr">publish</span>Publish
          </button>
        </div>
      </div>
      {/* the floating hover label — rendered OUTSIDE .toolbar so the
          toolbar's overflow-x can never clip it */}
      {tip && (
        <div className="ttip" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
