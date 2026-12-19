/* ============================================================
   Topbar.tsx — the white top bar.
   Brand (logo + name) · Workspaces dropdown · Calendar / ToDo ·
   global search · Create split button · help / bell / avatar.
   Markup copied from the prototype <header class="topbar">.
   The open workspace now comes FROM THE URL (/w/:wsId) and
   switching workspaces just navigates — so the top bar state
   survives refresh and back/forward like everything else.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { useMatch } from 'react-router-dom';
import { CreateMenu } from './CreateMenu';
import { WorkspaceMenu } from '../../features/workspaces/WorkspaceMenu';
import { useNewWsForm } from '../../features/workspaces/newWsStore';
import { resetDemoWorld } from '../../lib/persist';
import { toast } from '../../lib/toast';
import { useSubspaceUi } from '../../features/subspaces/subspaceUiStore';

/** Transparent full-screen layer that closes a dropdown when you
    click anywhere outside it (React way of doing the prototype's
    document click handler). stopPropagation is ESSENTIAL: without
    it the same click bubbles up to the navtab's own onClick, which
    re-toggles the dropdown open — the "won't retract" bug. */
function PopBackdrop({ onClose }: { onClose: () => void }) {
  return <div className="pop-backdrop" onClick={(e) => { e.stopPropagation(); onClose(); }} />;
}

export function Topbar() {
  /* Topbar renders ABOVE <Routes>, so useParams() would be empty here —
     useMatch works anywhere under the router and reads the same URL.
     pageId (or null on the workspace home) feeds the Create menu so a
     new page is created as a CHILD of the page you're on. */
  const match = useMatch('/w/:wsId/:pageId?');
  const subspaceMatch = useMatch('/w/:wsId/s/:subspaceId');
  const wsId = match?.params.wsId ?? subspaceMatch?.params.wsId ?? null;
  const pageId = match?.params.pageId ?? null;
  const view = wsId ? ('ws' as const) : ('home' as const);
  const [wsOpen, setWsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const openNewSubspace = useSubspaceUi((s) => s.openNewSubspace);
  const openNewWsForm = useNewWsForm((s) => s.openNewWsForm);
  const searchRef = useRef<HTMLInputElement>(null);

  /* Ctrl+K focuses the global search, like the prototype */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="topbar">
      {/* ---------- brand ---------- */}
      <div className="brand">
        <button
          className="icon-btn"
          data-tip="Loomy app switcher"
          onClick={() => toast('App switcher — other Loomy apps (Phase 2)')}
        >
          <span className="msr">apps</span>
        </button>
        {/* Loomy mascot logo — same SVG as the prototype */}
        <svg width="26" height="26" viewBox="0 0 256 256" aria-hidden="true">
          <defs>
            <linearGradient id="lbg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8A7CFF" />
              <stop offset="1" stopColor="#C08CFF" />
            </linearGradient>
          </defs>
          <rect width="256" height="256" rx="60" fill="url(#lbg)" />
          <path d="M30 22 L33.5 30.5 L42 34 L33.5 37.5 L30 46 L26.5 37.5 L18 34 L26.5 30.5 Z" fill="#fff" opacity=".9" />
          <circle cx="230" cy="30" r="5" fill="#fff" opacity=".6" />
          <circle cx="26" cy="226" r="4" fill="#fff" opacity=".5" />
          <rect x="48" y="50" width="160" height="176" rx="28" fill="#2D2A4A" opacity=".18" />
          <rect x="48" y="40" width="160" height="176" rx="28" fill="#FFFFFF" />
          <circle cx="104" cy="92" r="9" fill="#2D2A4A" />
          <circle cx="152" cy="92" r="9" fill="#2D2A4A" />
          <circle cx="107" cy="89" r="3" fill="#fff" />
          <circle cx="155" cy="89" r="3" fill="#fff" />
          <ellipse cx="86" cy="112" rx="10" ry="6" fill="#FFB3C7" opacity=".85" />
          <ellipse cx="170" cy="112" rx="10" ry="6" fill="#FFB3C7" opacity=".85" />
          <path d="M116 110 Q128 124 140 110" fill="none" stroke="#2D2A4A" strokeWidth="5" strokeLinecap="round" />
          <g strokeWidth="14" strokeLinecap="round" fill="none">
            <line x1="66" y1="160" x2="190" y2="160" stroke="#8E7BFF" />
            <line x1="66" y1="182" x2="190" y2="182" stroke="#4DA3FF" />
          </g>
          <g strokeWidth="14" strokeLinecap="round" fill="none">
            <line x1="88" y1="138" x2="88" y2="200" stroke="#FF8FB1" />
            <line x1="128" y1="138" x2="128" y2="200" stroke="#FFC857" />
            <line x1="168" y1="138" x2="168" y2="200" stroke="#5EE0C0" />
          </g>
          <g strokeWidth="14" strokeLinecap="butt" fill="none">
            <line x1="128" y1="152" x2="128" y2="168" stroke="#FFC857" />
            <line x1="88" y1="174" x2="88" y2="190" stroke="#FF8FB1" />
            <line x1="168" y1="174" x2="168" y2="190" stroke="#5EE0C0" />
          </g>
        </svg>
        <span className="brand-name" title="Loomy — weaving notes and apps together">Loomy</span>
      </div>

      {/* ---------- center nav tabs ---------- */}
      <nav className="navtabs">
        <div
          className={'navtab' + (wsOpen ? ' open' : '') + (view === 'ws' ? ' active' : '')}
          role="button"
          tabIndex={0}
          onClick={() => setWsOpen((v) => !v)}
        >
          <span className="msr">grid_view</span>Workspaces<span className="msr chev">expand_more</span>
          {wsOpen && (
            <>
              <PopBackdrop onClose={() => setWsOpen(false)} />
              <div className="dd-panel open" onClick={(e) => e.stopPropagation()}>
                <WorkspaceMenu
                  currentWsId={wsId ?? null}
                  onDone={() => setWsOpen(false)}
                />
              </div>
            </>
          )}
        </div>

        <button
          className="navtab"
          onClick={() => toast('Calendar view — a later iteration', 'calendar_month')}
        >
          <span className="msr">calendar_month</span>Calendar
        </button>
        <button
          className="navtab"
          onClick={() => toast('ToDo view — a later iteration', 'checklist')}
        >
          <span className="msr">checklist</span>ToDo
        </button>
      </nav>

      {/* ---------- right side ---------- */}
      <div className="top-right">
        <div className="gsearch">
          <span className="msr">search</span>
          <input
            ref={searchRef}
            placeholder="Search everything"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === 'Enter') toast('Full-text search — next iteration', 'search');
            }}
          />
          <span className="kbd">Ctrl K</span>
        </div>

        <div className="create-split">
          <button
            className="btn-create"
            onClick={() => {
              if (wsId) openNewSubspace(wsId);
              else openNewWsForm();
            }}
          >
            <span className="msr">add</span>{wsId ? 'Create subspace' : 'Create Workspace'}
          </button>
          <button
            className="btn-create-more"
            data-tip="Create from template"
            onClick={() => setCreateOpen((v) => !v)}
          >
            <span className="msr">more_horiz</span>
          </button>
          {createOpen && (
            <>
              <PopBackdrop onClose={() => setCreateOpen(false)} />
              <div className="dd-panel dd-right open" onClick={(e) => e.stopPropagation()}>
                <CreateMenu wsId={wsId} pageId={pageId} onDone={() => setCreateOpen(false)} />
              </div>
            </>
          )}
        </div>

        <button className="icon-btn" data-tip="Help" onClick={() => toast('Help center — Phase 2')}>
          <span className="msr">help</span>
        </button>
        <button
          className="icon-btn bell"
          data-tip="Notifications"
          onClick={() => toast('2 notifications — reviewed pages and scheduled reviews', 'notifications')}
        >
          <span className="msr">notifications</span>
        </button>
        {/* avatar = demo-account menu. Besides the sign-in stub it owns
            "Reset demo data" (persist.ts): one click wipes the localStorage
            snapshot and reloads into the pristine seed — the escape hatch
            for "I want the demo back the way it was". */}
        <div className="acct-wrap">
          <button
            className="avatar"
            data-tip="Account"
            onClick={() => setAcctOpen((v) => !v)}
          >
            <span className="msr">person</span>
          </button>
          {acctOpen && (
            <>
              <PopBackdrop onClose={() => setAcctOpen(false)} />
              <div className="dd-panel dd-right open" onClick={(e) => e.stopPropagation()}>
                <div className="dd-g">Demo account</div>
                <button
                  className="dd-item"
                  onClick={() => { setAcctOpen(false); toast('Google sign-in — later iteration', 'login'); }}
                >
                  <span className="msr">login</span>
                  <div>
                    <span>Sign in with Google</span>
                    <small>Real auth arrives with the backend</small>
                  </div>
                </button>
                <div className="dd-div" />
                <button
                  className="dd-item"
                  onClick={() => {
                    setAcctOpen(false);
                    if (window.confirm('Reset all demo data? Your workspaces, pages and edits are cleared and the seeded demo comes back.')) {
                      resetDemoWorld();
                    }
                  }}
                >
                  <span className="msr">restart_alt</span>
                  <div>
                    <span>Reset demo data</span>
                    <small>Back to the seeded workspaces &amp; pages</small>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
