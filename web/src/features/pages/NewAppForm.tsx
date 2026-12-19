/* ============================================================
   NewAppForm.tsx — the "New micro-app" / "App settings" modal
   (0.10.0). The Create menu opens it in NEW mode; an app page's
   "App settings" button opens it in EDIT mode (useAppForm store).

   The design doc's MicroAppForm, mock edition — a deliberately THIN
   registry (§3.5): name (the page title), entry URL, description,
   hosting provider, storage provider. Nothing else: the app itself
   lives on its own origin with its own storage, and Loomy only
   registers where to find it.

   The generation-prompt helper implements the "generate" half of the
   loop (design doc, Appendix B): it assembles the fixed prompt with
   the form's slots filled in, copies it to the clipboard, and the
   user pastes it into any capable LLM → gets a single-file
   index.html → deploys it (Vercel / Firebase Hosting / …) → pastes
   the entry URL back here. Entry-URL rules live in urlCheck() and
   mirror §4.5 exactly: https:// only, never Loomy's own origin,
   localhost tolerated for local testing.
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import { PAGES } from '../../lib/mockData';
import { appSource } from '../../lib/appFiles';
import { toast } from '../../lib/toast';
import type { AppSource } from '../../types';
import { useAppForm } from './appFormStore';
import { useCreateAppPage, useSaveAppSettings } from './queries';

const HOSTS = ['Vercel', 'Firebase Hosting', 'Cloudflare Pages', 'GitHub Pages', 'Other'];
const STORES = ['Supabase', 'Firebase', 'None'];

/* ---------- entry-URL validation (design doc §4.5, verbatim rules) ----------
   Returns the normalized URL plus a live hint for the field. `ok`
   gates the submit button; `warn` still submits (dev localhost). */
function urlCheck(raw: string): { url: string; ok: boolean; warn?: boolean; hint?: string } {
  const s = raw.trim();
  if (!s) return { url: '', ok: false, hint: 'Required — where the app is deployed' };
  const withScheme = s.includes('://') ? s : `https://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { url: withScheme, ok: false, hint: 'That does not look like a URL' };
  }
  const sameOrigin =
    typeof window !== 'undefined' &&
    u.origin === window.location.origin; // allow-same-origin on our own origin = escape hatch — hard no
  if (sameOrigin) return { url: withScheme, ok: false, hint: 'That is Loomy\u2019s own origin — an app must live on a separate origin' };
  if (u.protocol === 'https:') return { url: withScheme, ok: true };
  const devHost = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');
  if (devHost) return { url: withScheme, ok: true, warn: true, hint: 'Dev URL — fine for local testing; deploy to https before you rely on it' };
  return { url: withScheme, ok: false, hint: 'https:// only — the registry accepts secure entry URLs' };
}

/** The design doc's Appendix B prompt, slots filled from the form. */
function generationPrompt(n: string, desc: string, store: string): string {
  const storage =
    store === 'Supabase'
      ? 'Persist ALL user data in Supabase using only that project\u2019s official client SDK. Initialize it from a CONFIG object at the top of the script that I will fill in myself; never hardcode keys inline elsewhere.'
      : store === 'Firebase'
        ? 'Persist ALL user data in Firebase using only that project\u2019s official client SDK. Initialize it from a CONFIG object at the top of the script that I will fill in myself; never hardcode keys inline elsewhere.'
        : 'No persistence needed — keep all user data in localStorage.';
  return `You are building a single-file web app (index.html) that I will embed in my personal notes app as a sandboxed iframe. Follow every rule below strictly.

OUTPUT FORMAT
- Exactly ONE complete, self-contained index.html with all CSS and JavaScript inline in <style> and <script> tags. No build step.
- No external dependencies except the storage SDK named below. No other CDNs, fonts, trackers or remote config files.
- Clean, modern, readable design: generous whitespace, soft low-saturation colors, responsive layout, no framework needed.
- ${storage}

HARD SECURITY RULES (non-negotiable)
- Never load resources from, or make requests to, these domains: [MY NOTES APP FRONTEND AND API DOMAINS].
- No eval(), no new Function(), no inline HTML event handlers; use addEventListener.
- Do not access window.top, window.parent, or the surrounding document; never send postMessage. You may only RECEIVE 'message' events as defined below and must verify event.origin before acting.
- Treat storage credentials as public: request only this app's own data, and scope database rules so only my user id can read/write it.

APP REQUIREMENT
${n || '[app name]'}${desc ? ` — ${desc}` : ''}
[Describe your app precisely: data model, filters, views, interactions, and what should happen on first run with empty data.]

DELIVERABLE
The complete index.html and nothing else — no commentary before or after.`;
}

async function copyPrompt(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* clipboard denied — give up quietly */ }
    ta.remove();
  }
}

export function NewAppForm() {
  const ctx = useAppForm((s) => s.ctx);
  const close = useAppForm((s) => s.close);
  const create = useCreateAppPage();
  const save = useSaveAppSettings();

  const editPage = ctx?.mode === 'edit' && ctx.pageId ? PAGES[ctx.pageId] : null;
  const isNew = ctx?.mode === 'new';

  /* the form draft — new mode starts empty, edit mode starts from the page */
  const [name, setName] = useState('');
  const [source, setSource] = useState<AppSource>('url');
  const [url, setUrl] = useState('');
  const [desc, setDesc] = useState('');
  const [host, setHost] = useState('Vercel');
  const [store, setStore] = useState('Supabase');
  const nameRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);

  /* reset the draft every time the modal opens, from the right source */
  useEffect(() => {
    if (!ctx) return;
    if (ctx.mode === 'edit') {
      const p = ctx.pageId ? PAGES[ctx.pageId] : null;
      if (!p || p.ty !== 'app') { close(); return; } // page vanished / wrong type — nothing to edit
      const src = appSource(p.app);
      setName(p.t);
      setSource(src);
      setUrl(p.app?.url ?? '');
      setDesc(p.app?.desc ?? '');
      setHost(src === 'url' ? (p.app?.host ?? 'Vercel') : 'Vercel');
      setStore(p.app?.store ?? (src === 'files' ? 'None' : 'Supabase'));
      setTimeout(() => (src === 'url' ? urlRef.current : nameRef.current)?.focus(), 30);
    } else {
      setName('');
      setSource('url');
      setUrl('');
      setDesc('');
      setHost('Vercel');
      setStore('Supabase');
      setTimeout(() => nameRef.current?.focus(), 30);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);

  /* Escape closes (same as the new-workspace form) */
  useEffect(() => {
    if (!ctx) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctx, close]);

  if (!ctx) return null;

  const chk = urlCheck(url);
  const canSubmit = name.trim().length > 0 && (source === 'files' || chk.ok);

  const pickSource = (next: AppSource) => {
    if (next === source) return;
    setSource(next);
    if (ctx.mode === 'new') setStore(next === 'files' ? 'None' : 'Supabase');
    if (next === 'url' && host === 'In-page') setHost('Vercel');
  };

  const submit = () => {
    if (!canSubmit || create.isPending || save.isPending) return;
    const base = { n: name.trim(), desc: desc.trim(), store };
    if (isNew) {
      if (source === 'files') {
        create.mutate({
          wsId: ctx.wsId!, parentId: ctx.parentId ?? null, subspaceId: ctx.subspaceId, ...base,
          source: 'files', url: '', host: 'In-page',
        });
      } else {
        create.mutate({
          wsId: ctx.wsId!, parentId: ctx.parentId ?? null, subspaceId: ctx.subspaceId, ...base,
          source: 'url', url: chk.url, host,
        });
      }
    } else if (editPage) {
      save.mutate({
        pageId: ctx.pageId!, wsId: editPage.ws, ...base,
        source, url: source === 'url' ? chk.url : '', host: source === 'url' ? host : 'In-page',
      });
    }
  };

  return (
    <div
      className="veil on"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="modal">
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>widgets</span>
          <b>{isNew ? 'New micro-app' : 'App settings'}</b>
          <button className="icon-btn" data-tip="Close" onClick={close}>
            <span className="msr">close</span>
          </button>
        </div>

        {isNew && (
          <div className="gen-box">
            <div className="gen-head">
              <span className="msr">auto_awesome</span>
              <div>
                <b>From prompt to page</b>
                <small>
                  {source === 'url'
                    ? 'Generate with any LLM → deploy the index.html it returns on its own origin → register the entry URL here.'
                    : 'Generate with any LLM → paste or import its index.html in App files → it runs right here in the sandbox.'}
                </small>
              </div>
              <button
                className="btn-sub"
                type="button"
                onClick={() => { void copyPrompt(generationPrompt(name, desc, store)).then(() => toast('Generation prompt copied — paste it into any capable LLM', 'content_copy')); }}
              >
                <span className="msr">content_copy</span>Copy prompt
              </button>
            </div>
          </div>
        )}

        <div className="m-lbl">Name</div>
        <div className="m-field">
          <input
            ref={nameRef}
            placeholder="e.g. DSA Question Tracker, Habit Logger, Reading Queue"
            maxLength={64}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          />
        </div>

        <div className="m-lbl">Source</div>
        <div className="m-seg" role="group" aria-label="App source">
          <button type="button" className={source === 'url' ? 'on' : ''} onClick={() => pickSource('url')}>
            Hosted URL
          </button>
          <button type="button" className={source === 'files' ? 'on' : ''} onClick={() => pickSource('files')}>
            In-page files
          </button>
        </div>

        {source === 'url' && (
          <>
            <div className="m-lbl">Entry URL</div>
            <div className="m-field">
              <input
                ref={urlRef}
                placeholder="https://your-app.vercel.app"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
              />
            </div>
            {chk.hint && (
              <div className={'m-hint ' + (chk.ok ? (chk.warn ? 'warn' : 'ok') : 'err')}>
                <span className="msr xs">{chk.ok ? (chk.warn ? 'warning' : 'check_circle') : 'error'}</span>
                {chk.hint}
              </div>
            )}
          </>
        )}

        <div className="m-lbl">
          Description <span className="opt-tag">optional</span>
        </div>
        <div className="m-field">
          <textarea
            rows={2}
            placeholder="What does this app do?"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </div>

        {source === 'url' ? (
          <div className="m-grid2">
            <div>
              <div className="m-lbl">Hosting</div>
              <div className="m-field">
                <select value={host} onChange={(e) => setHost(e.target.value)}>
                  {HOSTS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            </div>
            <div>
              <div className="m-lbl">Storage</div>
              <div className="m-field">
                <select value={store} onChange={(e) => setStore(e.target.value)}>
                  {STORES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="m-lbl">
              Storage <span className="opt-tag">used by your app&rsquo;s code</span>
            </div>
            <div className="m-field">
              <select value={store} onChange={(e) => setStore(e.target.value)}>
                {STORES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </>
        )}

        <div className="m-note">
          <span className="msr xs">shield</span>
          {source === 'url'
            ? 'Runs in a sandboxed iframe on a separate origin — it never sees your Loomy data or credentials.'
            : `Runs in an opaque-origin sandbox — no Loomy DOM, cookies or data access. ${
                isNew
                  ? 'Starter files (index.html, styles.css, app.js) are created and App files opens next.'
                  : 'Manage its HTML, CSS, JS, JSON and SVG files in App files.'
              }`}
        </div>

        <div className="m-act">
          <button className="btn-sub" type="button" onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={!canSubmit} onClick={submit}>
            <span className="msr">{isNew ? 'add' : 'save'}</span>{isNew ? 'Create app' : 'Save settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
