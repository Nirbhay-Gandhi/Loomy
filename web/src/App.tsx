/* ============================================================
   App.tsx — the shell of the whole app + the URL map.

   URL structure (react-router, client-side):
     /workspaces          → workspaces home (the grid of cards)
     /w/:wsId             → inside a workspace (welcome/subspaces home)
      /w/:wsId/s/:subspaceId → a subspace's filtered welcome page
     /w/:wsId/:pageId     → a specific page open as the active tab
     anything else        → REDIRECT to /workspaces

   Why this shape:
     • every screen has its OWN path — refresh, back/forward,
       bookmarks and "copy link" all work (like Confluence's
       /PBFE/833572/82768378, but flat and stable);
     • / is the naked domain people type, /workspaces is the
       readable name of that screen — so / just redirects
       (replace, no history entry) and /workspaces is canonical;
     • unknown paths REDIRECT instead of silently rendering the
       home view under a wrong URL — the URL you see is always
       the screen you're on, no exceptions;
     • /w/ is a short reserved prefix so future top-level
       routes (login, settings, templates) never collide;
     • the open TABS are session state (tab store) — the URL
       only records which page is active, so pasting a link
       simply opens that page as a new tab.
   ============================================================ */
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Topbar } from './components/layout/Topbar';
import { Toasts } from './components/ui/Toasts';
import { NewAppForm } from './features/pages/NewAppForm';
import { NewPdfForm } from './features/pages/NewPdfForm';
import { AppFilesModal } from './features/pages/AppFilesModal';
import { NewWorkspaceForm } from './features/workspaces/NewWorkspaceForm';
import { WorkspacesHome } from './features/workspaces/WorkspacesHome';
import { WorkspaceView } from './features/workspaces/WorkspaceView';
import { SubspaceModals } from './features/subspaces/SubspaceModals';

/** "/workspaces" — the workspaces overview. */
function HomeSection() {
  const navigate = useNavigate();
  return (
    <section className="view home on">
      <WorkspacesHome onEnterWs={(id) => navigate(`/w/${id}`)} />
    </section>
  );
}

/** "/w/:wsId" and "/w/:wsId/:pageId" — everything inside a workspace. */
function WsSection() {
  const { wsId } = useParams();
  return (
    <section className="view wsview on">
      {wsId && <WorkspaceView key={wsId} wsId={wsId} />}
    </section>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Topbar />

      <div className="frame">
        <main className="views">
          <Routes>
            {/* naked domain → the workspaces home, at its canonical path */}
            <Route path="/" element={<Navigate to="/workspaces" replace />} />
            <Route path="/workspaces" element={<HomeSection />} />
            <Route path="/w/:wsId" element={<WsSection />} />
            <Route path="/w/:wsId/s/:subspaceId" element={<WsSection />} />
            <Route path="/w/:wsId/:pageId" element={<WsSection />} />
            {/* unknown path → redirect (never render home under a wrong URL) */}
            <Route path="*" element={<Navigate to="/workspaces" replace />} />
          </Routes>
        </main>
      </div>

      <Toasts />
      {/* mounted once, opened from anywhere via their zustand stores */}
      <NewWorkspaceForm />
      {/* 0.10.0 — the micro-app registration modal (Create menu + App settings) */}
      <NewAppForm />
      {/* PDF reader page creation modal */}
      <NewPdfForm />
      {/* in-page file-app code editor (App files) */}
      <AppFilesModal />
      {/* subspace creation + page/app destination picker */}
      <SubspaceModals />
    </BrowserRouter>
  );
}
