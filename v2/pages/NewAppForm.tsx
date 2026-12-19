/*
  ================================================================
  NewAppForm.tsx — the "New micro-app" / "Edit app" modal.
  The Create menu opens it in NEW mode; an app page's header
  button opens it in EDIT mode (useAppForm store).

  Two kinds of app (0.11.0):
  • Code files (built-in) — upload or paste the app's HTML/CSS/JS
    (plus images, JSON...). Loomy stores them; the app host serves them
    on the app's own origin (web/appHost.ts). Nothing to deploy.
  • Hosted URL (0.10.0) — the app is deployed elsewhere; Loomy
    stores the entry URL only. urlCheck() mirrors §4.5: https://
    only, never Loomy's own origin, localhost tolerated for dev.

  The generation-prompt helper copies a ready-made LLM prompt
  tuned to the chosen kind and storage.
  ================================================================
*/
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { bridgeSource } from '../../lib/appBridge';
import {
  APP_CODE_LIMIT, APP_CODE_WARN, appHeightMode, filesSize, fmtSize, isHtmlFile, isTextFile, pickEntry, STARTER_HTML,
} from '../../lib/appFiles';
import { appOrigin } from '../../lib/appHost';
import { PAGES } from '../../lib/mockData';
import { copyText } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import type { AppFile, MicroAppEmbed } from '../../types';
import { useAppForm } from './appFormStore';
import { useCreateAppPage, useSaveAppSettings } from './queries';

type Kind = 'code' | 'url';

const HOSTS = ['Vercel', 'Firebase Hosting', 'Cloudflare Pages', 'GitHub Pages', 'Other'];
const STORES: Record<Kind, string[]> = {
  code: ['Browser', 'Supabase', 'Firebase', 'None'],
  url: ['Supabase', 'Firebase', 'None'],
};
const STORE_LABEL: Record<string, string> = { Browser: 'Browser (localStorage / IndexedDB)' };

/* ---------- entry-URL validation (design doc §4.5, verbatim rules) ---------- */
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
  const sameOrigin = u.origin === window.location.origin; // allow-same-origin on our own origin = escape hatch — hard no
  if (sameOrigin) return { url: withScheme, ok: false, hint: 'That is Loomy’s own origin — an app must live on a separate origin' };
  if (u.protocol === 'https:') return { url: withScheme, ok: true };
  const devHost = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');
  if (devHost) return { url: withScheme, ok: true, warn: true, hint: 'Dev URL — fine for local testing; deploy to https before you rely on it' };
  return { url: withScheme, ok: false, hint: 'https:// only — the registry accepts secure entry URLs' };
}

/** The generation prompt, slots filled from the form. */
function generationPrompt(kind: Kind, n: string, store: string): string {
  const sdk = (name: string) =>
    `Persist ALL user data in ${name} using only that project's official client SDK from a public CDN. Initialize it from a CONFIG object at the top of the script that I will fill in myself; never hardcode credentials.`;
  const storage =
    store === 'Browser'
      ? 'Persist ALL user data in the browser with localStorage (JSON-encoded values) or IndexedDB for larger data.'
      : store === 'Supabase'
        ? sdk('Supabase')
        : store === 'Firebase'
          ? sdk('Firebase')
          : 'No persistence needed — keep state in memory.';

  const format =
    kind === 'code'
      ? `- Entry file index.html. One self-contained file is simplest; extra files (style.css, app.js, ES modules, images, data.json) linked with RELATIVE paths also work.
- No build step. External libraries only if truly needed, loaded from jsDelivr, unpkg or cdnjs.
- The app runs on its own origin inside an iframe. File-system pickers (showOpenFilePicker etc.) only work when it is opened in a full tab, so offer a normal <input type="file"> fallback where possible.
- To link to a page of my notes app, use its full URL (for example http://localhost:3000/w/WORKSPACE/PAGE); the notes app opens such links in its own tabs.`
: `- Exactly ONE complete, self-contained index.html with all CSS and JavaScript inline in <style> and <script> tags. No build step.
- No external dependencies except the storage SDK named below. No other CDNs, fonts, trackers or remote config files.`;

  const domains =
    kind === 'url' ? '\n- Never load resources from, or make requests to, these domains: [MY NOTES APP FRONTEND AND API DOMAINS].' : '';

  return `You are building a small web app that I will embed in my personal notes app as a sandboxed iframe. Follow every rule below strictly.

OUTPUT FORMAT
${format}
- Clean, modern, readable design: generous whitespace, soft low-saturation colors, responsive layout, no framework needed.
- ${storage}

HARD SECURITY RULES (non-negotiable)${domains}
- No eval(), no new Function(), no inline HTML event handlers; use addEventListener.
- Do not access window.top, window.parent, or the surrounding document; never send postMessage.
- Treat storage credentials as public: request only this app's own data, and scope database rules so only MY user ID can read/write it.

APP REQUIREMENT
${n || '[app name]'}
[Describe your app precisely: data model, filters, views, interactions, and what should happen on first run with empty data.]

DELIVERABLE
The complete file(s) and nothing else — no commentary before or after.`;
}

/** Read an uploaded file: text as text, everything else as a data: URL. */
function readUpload(file: File, name: string): Promise<AppFile> {
  if (isTextFile(name)) return file.text().then((content) => ({ name, content }));
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name, content: String(r.result) });
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Folder uploads report "myapp/css/a.css" — drop the top folder. Hidden files/folders and node_modules are skipped. */
function uploadName(file: File): string | null {
  const parts = (file.webkitRelativePath || file.name).split('/');
  if (file.webkitRelativePath && parts.length > 1) parts.shift();
  if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) return null;
  return parts.join('/');
}

/* Focus a field once the modal has painted — unless the user already clicked
   into one (a delayed focus must never pull the cursor out of a field). */
function focusSoon(el: HTMLElement | null) {
  setTimeout(() => {
    if (!document.activeElement?.closest('.modal')) el?.focus();
  }, 30);
}

export function NewAppForm() {
  const ctx = useAppForm((s) => s.ctx);
  const close = useAppForm((s) => s.close);
  const create = useCreateAppPage();
  const save = useSaveAppSettings();

  const editPage = ctx?.mode === 'edit' && ctx.pageId ? PAGES[ctx.pageId] : null;
  const isNew = ctx?.mode === 'new';

  const [kind, setKind] = useState<Kind>('code');
  const [name, setName] = useState('');
  const [store, setStore] = useState('Browser');
  const [height, setHeight] = useState<'auto' | 'fit'>('auto');
  const [url, setUrl] = useState('');
  const [host, setHost] = useState('Vercel');
  const [files, setFiles] = useState<AppFile[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | undefined>();
  const [dragOver, setDragOver] = useState(false);
  const [newName, setNewName] = useState<string | null>(null); // inline "New file" field; null = closed
  const [newErr, setNewErr] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  /* reset the draft every time the modal opens, from the right source */
  useEffect(() => {
    if (!ctx) return;
    if (ctx.mode === 'edit') {
      const p = ctx.pageId ? PAGES[ctx.pageId] : null;
      if (!p || p.ty !== 'app') { close(); return; } // page vanished / wrong type — nothing to edit
      const a = p.app;
      const k: Kind = a?.kind === 'code' || !a?.url ? 'code' : 'url';
      const fs = a?.files ?? [];
      setKind(k);
      setName(p.t);
      const st = a?.store === 'Loomy' ? 'Browser' : a?.store;
      setStore(st && STORES[k].includes(st) ? st : STORES[k][0]);
      setUrl(a?.url ?? '');
      setHost(a?.host ?? 'Vercel');
      setHeight(appHeightMode(a));
      setFiles(fs);
      const e = pickEntry(fs, a?.entry);
      setEntry(e);
      setActive(e ?? fs[0]?.name ?? null);
      focusSoon((k === 'url' ? urlRef : nameRef).current);
    } else {
      setKind('code');
      setName('');
      setStore('Browser');
      setUrl('');
      setHost('Vercel');
      setHeight('auto');
      setFiles([{ name: 'index.html', content: STARTER_HTML }]);
      setEntry('index.html');
      setActive('index.html');
      focusSoon(nameRef.current);
    }
    setNewName(null);
    setNewErr('');
  }, [ctx, close]);

  /* keep the entry valid as files come and go */
  useEffect(() => { setEntry((e) => pickEntry(files, e)); }, [files]);

  /* Escape closes (same as the new-workspace form) */
  useEffect(() => {
    if (!ctx) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctx, close]);

  if (!ctx) return null;

  const switchKind = (k: Kind) => {
    setKind(k);
    if (!STORES[k].includes(store)) setStore(STORES[k][0]);
    if (isNew) setHeight(k === 'code' ? 'auto' : 'fit');
  };

  /* ---------- files ---------- */
  const addUploads = async (list: FileList | File[]) => {
    const picked = Array.from(list)
      .map((f) => ({ f, n: uploadName(f) }))
      .filter((x): x is { f: File; n: string } => !!x.n);
    if (!picked.length) return;
    let read: AppFile[];
    try {
      read = await Promise.all(picked.map(({ f, n }) => readUpload(f, n)));
    } catch {
      toast('Could not read one of the files', 'error');
      return;
    }
    // functional update: two quick uploads must both land
    setFiles((prev) => {
      const byName = new Map(prev.map((f) => [f.name, f]));
      // a new upload replaces the untouched starter file and same-named files
      if (prev.length === 1 && prev[0].content === STARTER_HTML) byName.clear();
      for (const f of read) byName.set(f.name, f);
      return Array.from(byName.values());
    });
    setActive(pickEntry(read) ?? read[0].name);
    toast(`Added ${read.length} file${read.length === 1 ? '' : 's'}`, 'upload_file');
  };

  const openNewFile = () => { setNewName(''); setNewErr(''); };
  const createFile = () => {
    const n = (newName ?? '').trim();
    if (!n) { setNewErr('Type a file name, e.g. app.js'); return; }
    if (n.split('/').some((p) => !p || p === '.' || p === '..')) { setNewErr('That file name is not valid'); return; }
    if (files.some((f) => f.name === n)) { setNewErr(`${n} already exists`); return; }
    const next = [...files, { name: n, content: '' }];
    setFiles(next);
    setActive(n);
    setNewName(null);
    setNewErr('');
  };

  const removeFile = (n: string) => {
    const f = files.find((x) => x.name === n);
    if (f?.content.trim() && !window.confirm(`Remove ${n}?`)) return;
    const next = files.filter((x) => x.name !== n);
    setFiles(next);
    const e = pickEntry(next, entry === n ? undefined : entry);
    setEntry(e);
    if (active === n) setActive(e ?? next[0]?.name ?? null);
  };

  const setContent = (n: string, content: string) =>
    setFiles((prev) => prev.map((f) => (f.name === n ? { ...f, content } : f)));

  /* Tab inserts two spaces instead of leaving the editor */
  const onEditorKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>, n: string) => {
    if (e.key !== 'Tab' || e.shiftKey) return;
    e.preventDefault();
    const ta = e.currentTarget;
    const { selectionStart: a, selectionEnd: b, value } = ta;
    setContent(n, value.slice(0, a) + '  ' + value.slice(b));
    requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = a + 2; });
  };

  /* ---------- validation + submit ---------- */
  const chk = urlCheck(url);
  const total = filesSize(files);
  const entryFile = files.find((f) => f.name === entry);
  const codeOk = !!entryFile?.content.trim() && total <= APP_CODE_LIMIT;
  const canSubmit = name.trim().length > 0 && (kind === 'code' ? codeOk : chk.ok);

  const submit = () => {
    if (!canSubmit || create.isPending || save.isPending) return;
    const app: MicroAppEmbed =
      kind === 'code'
        ? { kind: 'code', files, entry, store, height, ...(editPage?.app?.library ? { library: editPage.app.library } : {}) }
        : { kind: 'url', url: chk.url, host, store, height };
    const input = { n: name.trim(), app };
    if (isNew) create.mutate({ wsId: ctx.wsId!, parentId: ctx.parentId ?? null, ...input });
    else if (editPage) save.mutate({ pageId: ctx.pageId!, wsId: editPage.ws, ...input });
  };

  const activeFile = files.find((f) => f.name === active);
  const htmlFiles = files.filter((f) => isHtmlFile(f.name));
  const sizeCls = total > APP_CODE_LIMIT ? 'err' : total > APP_CODE_WARN ? 'warn' : 'ok';

  return (
    <div
      className="veil on"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className={'modal ' + (kind === 'code' ? 'modal-wide' : '')}>
        <div className="m-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>widgets</span>
          <b>{isNew ? 'New micro-app' : 'Edit app'}</b>
          <button className="icon-btn" aria-label="Close" onClick={close}>
            <span className="msr">close</span>
          </button>
        </div>

        <div className="m-seg app-kind">
          <button type="button" className={kind === 'code' ? 'on' : ''} onClick={() => switchKind('code')}>
            <span className="msr xs">code</span>Code files
          </button>
          <button type="button" className={kind === 'url' ? 'on' : ''} onClick={() => switchKind('url')}>
            <span className="msr xs">link</span>Hosted URL
          </button>
        </div>
        <div className="app-kind-hint">
          {kind === 'code'
            ? 'Paste or upload your app’s HTML, CSS and JS. Loomy stores it and runs it on its own address. Nothing to deploy.'
            : 'Your app is deployed elsewhere (Vercel, Firebase Hosting…). Loomy embeds its URL.'}
        </div>

        {isNew && (
          <div className="gen-box">
            <div className="gen-head">
              <span className="msr">auto_awesome</span>
              <div>
                <b>From prompt to page</b>
                <small>
                  {kind === 'code'
                    ? 'Copy the prompt into any LLM, then paste the index.html it returns below.'
                    : 'Generate with any LLM → deploy what it returns on its own origin → register the URL here.'}
                </small>
              </div>
              <button
                className="btn-sub"
                type="button"
                onClick={() => { void copyText(generationPrompt(kind, name, store)).then(() => toast('Generation prompt copied — paste it into any capable LLM.', 'content_copy')); }}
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

        {kind === 'code' ? (
          <>
            <div className="m-lbl cf-lbl">
              Files
              <span className="cf-acts">
                <button type="button" onClick={() => fileInput.current?.click()}>
                  <span className="msr xs">upload_file</span>Upload files
                </button>
                <button type="button" onClick={() => folderInput.current?.click()}>
                  <span className="msr xs">drive_folder_upload</span>Upload folder
                </button>
                <button type="button" onClick={openNewFile}>
                  <span className="msr xs">add</span>New file
                </button>
              </span>
            </div>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => { if (e.target.files) void addUploads(e.target.files); e.target.value = ''; }}
            />
            <input
              ref={folderInput}
              type="file"
              
              hidden
              {...{ webkitdirectory: '' }}
              onChange={(e) => { if (e.target.files) void addUploads(e.target.files); e.target.value = ''; }}
            />
            <div
              className={'code-files' + (dragOver ? ' drag' : '')}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files.length) void addUploads(e.dataTransfer.files);
              }}
            >
              {files.length > 0 && (
                <div className="cf-tabs">
                  {files.map((f) => (
                    <div
                      key={f.name}
                      className={'cf-tab' + (f.name === active ? ' on' : '')}
                      onClick={() => setActive(f.name)}
                      title={f.name}
                    >
                      {f.name === entry && <span className="msr xs" title="Entry file — the app starts here">play_arrow</span>}
                      <span className="cf-name">{f.name}</span>
                      <button
                        type="button"
                        className="cf-x"
                        title={`Remove ${f.name}`}
                        onClick={(e) => { e.stopPropagation(); removeFile(f.name); }}
                      >
                        <span className="msr xs">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {newName !== null && (
                <div className="cf-new">
                  <span className="msr xs">note_add</span>
                  <input
                    autoFocus
                    value={newName}
                    placeholder="File name, e.g. app.js, style.css, about.html"
                    onChange={(e) => { setNewName(e.target.value); setNewErr(''); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); createFile(); }
                      if (e.key === 'Escape') { e.stopPropagation(); setNewName(null); } // close the field, not the modal
                    }}
                  />
                  <button type="button" className="btn-pri" onClick={createFile}>Add</button>
                  <button type="button" className="btn-sub" onClick={() => setNewName(null)}>Cancel</button>
                  {newErr && <span className="cf-new-err"><span className="msr xs">error</span>{newErr}</span>}
                </div>
              )}
              {activeFile ? (
                isTextFile(activeFile.name) ? (
                  <textarea
                    className="cf-editor"
                    spellCheck={false}
                    value={activeFile.content}
                    placeholder={isHtmlFile(activeFile.name) ? 'Paste your app’s HTML here' : 'File contents'}
                    onChange={(e) => setContent(activeFile.name, e.target.value)}
                    onKeyDown={(e) => onEditorKey(e, activeFile.name)}
                  />
                ) : (
                  <div className="cf-bin">
                    {activeFile.content.startsWith('data:image/') && <img src={activeFile.content} alt={activeFile.name} />}
                    <small>Binary file · {fmtSize(activeFile.content.length)} · referenced by name from your code</small>
                  </div>
                )
              ) : (
                <div className="cf-empty">
                  <span className="msr">upload_file</span>
                  Drop your app&rsquo;s files here, or use <b>New file</b> and paste the code.
                </div>
              )}
            </div>
            <div className="cf-foot">
              {htmlFiles.length > 1 && (
                <label>
                  Starts at
                  <select value={entry} onChange={(e) => setEntry(e.target.value)}>
                    {htmlFiles.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
                  </select>
                </label>
              )}
              <span className={'m-hint ' + (entryFile?.content.trim() ? sizeCls : 'err')}>
                <span className="msr xs">
                  {!entryFile?.content.trim() || sizeCls === 'err' ? 'error' : sizeCls === 'warn' ? 'warning' : 'check_circle'}
                </span>
                {!entryFile
                  ? 'Add an .html file — the app starts there'
                  : !entryFile.content.trim()
                    ? `${entryFile.name} is empty`
                    : `${files.length} file${files.length === 1 ? '' : 's'} · ${fmtSize(total)}` +
                      (sizeCls === 'err' ? ` — over the ${fmtSize(APP_CODE_LIMIT)} limit` : sizeCls === 'warn' ? ' — large; consider smaller images' : '')}
              </span>
            </div>
          </>
        ) : (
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

        {kind === 'url' && (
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
              <div className="m-lbl">Data storage</div>
              <div className="m-field">
                <select value={store} onChange={(e) => setStore(e.target.value)}>
                  {STORES.url.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
        <div className={kind === 'code' ? 'm-grid2' : ''}>
          <div>
            <div className="m-lbl">Height</div>
            <div className="m-field">
              <select value={height} onChange={(e) => setHeight(e.target.value as 'auto' | 'fit')}>
                <option value="auto">Grow with content (page scrolls)</option>
                <option value="fit">Fit to window (app scrolls inside)</option>
              </select>
            </div>
          </div>
          {kind === 'code' && (
            <div>
              <div className="m-lbl">Data storage</div>
              <div className="m-field">
                <select value={store} onChange={(e) => setStore(e.target.value)}>
                  {STORES.code.map((s) => <option key={s} value={s}>{STORE_LABEL[s] ?? s}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>
        {kind === 'url' && height === 'auto' && (
          <div className="snip-box">
            <div>
              <b>One step in your app</b>
              <small>
                Paste this snippet into your app&rsquo;s <code>&lt;head&gt;</code> and redeploy. It lets Loomy size
                the app to its content and opens links to Loomy pages as Loomy tabs. Without it the app stays
                window-sized.
              </small>
            </div>
            <button
              type="button"
              className="btn-sub"
              onClick={() => {
                void copyText(`<script>/* Loomy embed helper */${bridgeSource(window.location.origin)}</script>`)
                  .then(() => toast('Snippet copied — paste it into your app’s <head>', 'content_copy'));
              }}
            >
              <span className="msr">content_copy</span>Copy snippet
            </button>
          </div>
        )}
        {kind === 'code' && store === 'Firebase' && (
          <div className="m-hint warn">
            <span className="msr xs">info</span>
            {editPage
              ? <>For Firebase Auth, add <b>{new URL(appOrigin(ctx.pageId!)).hostname}</b> to Authorized domains in the Firebase console.</>
              : 'For Firebase Auth, add the app’s address (shown on its page after creating it) to Authorized domains in the Firebase console.'}
          </div>
        )}

        <div className="m-note">
          <span className="msr xs">shield</span>
          {kind === 'code'
            ? 'Runs on its own separate address, like any website. It can’t see your Loomy data, session or other apps, and can’t navigate this tab. Links to Loomy pages open as Loomy tabs.'
            : 'Runs in a sandboxed iframe on a separate origin. It never sees your Loomy data or credentials.'}
        </div>

        <div className="m-act">
          <button className="btn-sub" type="button" onClick={close}>Cancel</button>
          <button className="btn-pri" type="button" disabled={!canSubmit} onClick={submit}>
            <span className="msr">{isNew ? 'add' : 'save'}</span>{isNew ? 'Create app' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}