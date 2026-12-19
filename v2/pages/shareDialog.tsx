/* ===================================================
  ShareDialog.tsx — "Share" (0.31.0). Creating the link is the act of opening
  the dialog: the page's address is copied to the clipboard at once and shown
  here with a Copy button. (The link is the page's own URL — anyone who can
  open this Loomy and the workspace can follow it; real access control comes
  with the backend.) Mounted once in App; opened through useShare.
  =================================================== */
import { useEffect, useRef, useState } from 'react';
import { copyText } from '../../lib/clipboard';
import { pageUrl } from '../../lib/links';
import { PAGES } from '../../lib/mockData';
import { useShare } from './shareStore';

export function ShareDialog() {
  const pageId = useShare((s) => s.pageId);
  const close = useShare((s) => s.close);
  const page = pageId ? PAGES[pageId] : undefined;
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = page && pageId ? pageUrl(page.ws, pageId) : '';

  useEffect(() => {
    if (!pageId || !url) return;
    setCopied(false);
    void copyText(url).then(() => setCopied(true)); // the link is created and copied as the dialog opens
    setTimeout(() => input.current?.select(), 60);
  }, [pageId, url]);

  useEffect(() => {
    if (!pageId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageId, close]);

  if (!pageId || !page) return null;
  return (
    <div className="veil on" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal" style={{ width: 460 }}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>share</span>
          <b>Share “{page.t || 'Untitled'}”</b>
          <button className="icon-btn" aria-label="Close" onClick={close}><span className="msr">close</span></button>
        </div>

        <div className="m-lbl">Link to this page</div>
        <div className="sh-row">
          <div className="m-field">
            <input ref={input} readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
          </div>
          <button
            className="btn-pri"
            type="button"
            onClick={() => { void copyText(url).then(() => setCopied(true)); input.current?.select(); }}
          >
            <span className="msr">{copied ? 'check' : 'content_copy'}</span>{copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <div className={'sh-state' + (copied ? ' ok' : '')} role="status">
          <span className="msr">{copied ? 'check_circle' : 'link'}</span>
          {copied ? 'The link is copied — paste it anywhere.' : 'Creating the link…'}
        </div>

        <div className="m-note">
          <span className="msr xs">info</span>
          Anyone who can open this Loomy and this workspace can follow the link. Per-person permissions come with the backend.
        </div>
        <div className="m-act"><button className="btn-pri" type="button" onClick={close}>Done</button></div>
      </div>
    </div>
  );
}