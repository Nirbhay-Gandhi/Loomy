/* ============================================================
   AppFilesModal.tsx — the in-page code editor for file-based
   micro-apps (source === 'files').

   Opened from three places through useAppForm.openAppFiles(pageId):
     • automatically after creating an "In-page files" micro-app
       (NewAppForm → useCreateAppPage → openAppFiles);
     • the primary "App files" action on a file app page's head;
     • "Add app files" / "Open App files" in AppView's empty states.

   It edits a DRAFT (files + entry + active file) in React state —
   nothing touches PAGES until "Save & run", which validates paths
   and limits and calls useSaveAppFiles (appFilesApi.saveAppFiles).
   Closing with unsaved changes asks for confirmation; Ctrl/Cmd+S
   inside the editor saves.

   Capabilities: new text file (extension whitelist), rename,
   delete, set any .html/.htm file as entry, import local text files
   (overwriting same-named files, so an LLM-generated index.html
   can replace the starter), live char/size usage, and validation
   errors in the footer. Actual compilation + sandboxing happens
   in microAppRuntime.ts / AppView.tsx.
   ============================================================ */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PAGES } from '../../lib/mockData';
import type { AppFile, PageInfo } from '../../types';
import {
  APP_FILE_EXTENSIONS,
  MAX_APP_FILES,
  MAX_APP_FILE_CHARS,
  MAX_APP_TOTAL_CHARS,
  defaultFileContent,
  fileExt,
  isHtmlPath,
  normalizeAppPath,
  resolveEntry,
  starterAppFiles,
  validateAppFiles,
  validateAppPath,
} from '../../lib/appFiles';
import { toast } from '../../lib/toast';
import { useAppForm } from './appFormStore';
import { useSaveAppFiles } from './queries';

interface Draft {
  files: AppFile[];
  entry: string;
  active: string;
  seeded: boolean;
}

function initDraft(page: PageInfo): Draft {
  const existing = page.app?.files;
  /* Undefined = never had files (e.g. a hosted app switched to
     in-page files): preload the starter project so the first save
     produces something runnable. An explicit empty array stays
     empty — the user cleared it on purpose. */
  const files = existing ? existing.map((f) => ({ ...f })) : starterAppFiles();
  const entry = resolveEntry(files, page.app?.entry) ?? '';
  return { files, entry, active: entry || files[0]?.path || '', seeded: !existing };
}

const ACCEPT_ATTR = APP_FILE_EXTENSIONS.map((e) => `.${e}`).join(',');

function iconForExt(ext: string): string {
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'js':
    case 'mjs':
      return 'javascript';
    case 'json':
    case 'webmanifest':
      return 'data_object';
    case 'svg':
      return 'image';
    case 'md':
    case 'txt':
      return 'description';
    case 'xml':
      return 'code';
    case 'csv':
      return 'table_chart';
    default:
      return 'draft';
  }
}

function sizeKb(chars: number): string {
  return `${(chars / 1000).toFixed(chars < 10_000 ? 1 : 0)} KB`;
}

export function AppFilesModal() {
  const pageId = useAppForm((s) => s.filesPageId);
  const page = pageId ? PAGES[pageId] : null;
  if (!pageId || !page || page.ty !== 'app') return null;
  return <AppFilesEditor key={pageId} pageId={pageId} page={page} />;
}

function AppFilesEditor({ pageId, page }: { pageId: string; page: PageInfo }) {
  const close = useAppForm((s) => s.closeAppFiles);
  const save = useSaveAppFiles();
  const wsId = page.ws;

  const [draft] = useState(() => initDraft(page));
  const [files, setFiles] = useState<AppFile[]>(draft.files);
  const [entry, setEntry] = useState(draft.entry);
  const [activePath, setActivePath] = useState(draft.active);
  const [dirty, setDirty] = useState(false);

  /* footer feedback: validation problems from add/rename/import/save, and
     a positive notice after a successful import */
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  /* inline "new file" row in the sidebar */
  const [adding, setAdding] = useState(false);
  const [newPath, setNewPath] = useState('');

  /* inline rename input in the file list */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');

  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const newFileRef = useRef<HTMLInputElement>(null);

  const active = files.find((f) => f.path === activePath) ?? files[0] ?? null;
  const effectiveEntry = resolveEntry(files, entry) ?? '';
  const htmlCount = files.filter((f) => isHtmlPath(f.path)).length;
  const totalChars = useMemo(() => files.reduce((n, f) => n + f.content.length, 0), [files]);
  const validation = useMemo(() => validateAppFiles(files), [files]);

  /* focus the "new file" input as soon as it appears */
  useEffect(() => {
    if (!adding) return;
    const t = window.setTimeout(() => newFileRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [adding]);

  const requestClose = () => {
    if (save.isPending) return;
    if (dirty && !window.confirm('Discard unsaved changes to this app\u2019s files?')) return;
    close();
  };

  /* Escape closes (with the dirty guard); inputs in rename/add mode
     stop propagation first so their own Escape cancels just the edit */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, save.isPending]);

  /* ---------- new file ---------- */
  const commitNewFile = () => {
    const pathErr = validateAppPath(newPath);
    if (pathErr) { setProblem(pathErr); setNotice(''); return; }
    const path = normalizeAppPath(newPath);
    if (files.some((f) => f.path === path)) {
      setProblem(`A file named ${path} already exists — rename it or import to replace it`);
      setNotice('');
      return;
    }
    if (files.length >= MAX_APP_FILES) {
      setProblem(`An app can hold at most ${MAX_APP_FILES} files`);
      setNotice('');
      return;
    }
    const nextFile: AppFile = { path, content: defaultFileContent(path) };
    const next = [...files, nextFile];
    const limitErr = validateAppFiles(next);
    if (limitErr) { setProblem(limitErr); setNotice(''); return; }
    setFiles(next);
    setActivePath(path);
    setEntry((cur) => resolveEntry(next, cur) ?? '');
    setAdding(false);
    setNewPath('');
    setProblem(null);
    setNotice('');
    setDirty(true);
  };

  /* ---------- rename ---------- */
  const startRename = (path: string) => {
    setRenaming(path);
    setRenameVal(path);
    setProblem(null);
    setNotice('');
  };

  const commitRename = () => {
    if (!renaming) return;
    const oldPath = renaming;
    const pathErr = validateAppPath(renameVal);
    if (pathErr) { setProblem(pathErr); setNotice(''); return; }
    const path = normalizeAppPath(renameVal);
    if (path === oldPath) { setRenaming(null); setProblem(null); return; }
    if (files.some((f) => f.path === path)) {
      setProblem(`A file named ${path} already exists`);
      setNotice('');
      return;
    }
    const next = files.map((f) => (f.path === oldPath ? { path, content: f.content } : f));
    const limitErr = validateAppFiles(next);
    if (limitErr) { setProblem(limitErr); setNotice(''); return; }
    const priorEntry = resolveEntry(files, entry);
    const nextEntry = resolveEntry(next, priorEntry === oldPath ? path : (priorEntry ?? path)) ?? '';
    setFiles(next);
    setEntry(nextEntry);
    setActivePath((cur) => (cur === oldPath ? path : cur));
    setRenaming(null);
    setProblem(null);
    setNotice('');
    setDirty(true);
  };

  /* ---------- delete ---------- */
  const deleteFile = (path: string) => {
    /* Direct delete from the draft — no confirmation prompt. The saved
       app is untouched until Save & run, and Cancel discards the draft. */
    const idx = files.findIndex((f) => f.path === path);
    const next = files.filter((f) => f.path !== path);
    const nextEntry = resolveEntry(next, entry) ?? '';
    const fallback = next[Math.min(Math.max(idx, 0), next.length - 1)] ?? null;
    setFiles(next);
    setEntry(nextEntry);
    setActivePath((cur) => {
      if (cur === path) return fallback?.path ?? '';
      return next.some((f) => f.path === cur) ? cur : (fallback?.path ?? '');
    });
    if (renaming === path) setRenaming(null);
    setProblem(null);
    setNotice('');
    setDirty(true);
  };

  /* ---------- entry + edits ---------- */
  const makeEntry = (path: string) => {
    if (!isHtmlPath(path) || effectiveEntry === path) return;
    setEntry(path);
    setDirty(true);
    setProblem(null);
    setNotice('');
  };

  const editContent = (path: string, content: string) => {
    setFiles((cur) => cur.map((f) => (f.path === path ? { ...f, content } : f)));
    setDirty(true);
    setProblem(null);
    setNotice('');
  };

  /* ---------- import local text files ---------- */
  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length || importing) return;
    setImporting(true);
    setProblem(null);
    setNotice('');
    let current = files.map((f) => ({ ...f }));
    const changes: string[] = [];
    const errors: string[] = [];
    let lastAdded = '';
    for (const file of picked) {
      const raw = file.name;
      const pathErr = validateAppPath(raw);
      if (pathErr) { errors.push(`${raw}: ${pathErr}`); continue; }
      const path = normalizeAppPath(raw);
      if (file.size > MAX_APP_FILE_CHARS * 4) {
        errors.push(`${raw}: max ${Math.round(MAX_APP_FILE_CHARS / 1000)} KB per file (text only)`);
        continue;
      }
      let text: string;
      try {
        text = await file.text();
      } catch {
        errors.push(`${raw}: could not be read as text`);
        continue;
      }
      if (text.length > MAX_APP_FILE_CHARS) {
        errors.push(`${raw}: max ${Math.round(MAX_APP_FILE_CHARS / 1000)} KB per file`);
        continue;
      }
      const idx = current.findIndex((f) => f.path === path);
      if (idx < 0 && current.length >= MAX_APP_FILES) {
        errors.push(`${raw}: app already holds ${MAX_APP_FILES} files`);
        continue;
      }
      const candidate = current.map((f) => ({ ...f }));
      if (idx >= 0) candidate[idx] = { path, content: text };
      else candidate.push({ path, content: text });
      const limitErr = validateAppFiles(candidate);
      if (limitErr) { errors.push(`${raw}: ${limitErr}`); continue; }
      current = candidate;
      changes.push(idx >= 0 ? `replaced ${path}` : `added ${path}`);
      lastAdded = path;
    }
    setImporting(false);
    if (changes.length) {
      const nextEntry = resolveEntry(current, entry) ?? '';
      setFiles(current);
      setEntry(nextEntry);
      if (lastAdded) setActivePath(lastAdded);
      setDirty(true);
      setNotice(`Imported ${changes.length} file${changes.length === 1 ? '' : 's'} — ${changes.join(', ')}`);
    }
    if (errors.length) {
      setProblem(`${errors.slice(0, 2).join(' \u00b7 ')}${errors.length > 2 ? ` \u00b7 +${errors.length - 2} more` : ''}`);
      if (changes.length) setNotice('');
    }
  };

  /* ---------- save & run ---------- */
  async function submit() {
    if (save.isPending) return;
    const err = validateAppFiles(files);
    if (err) { setProblem(err); setNotice(''); return; }
    if (files.length === 0) { setProblem('Add at least one file before saving'); return; }
    setProblem(null);
    try {
      await save.mutateAsync({
        pageId,
        wsId,
        files: files.map((f) => ({ path: normalizeAppPath(f.path), content: f.content })),
        entry: effectiveEntry || undefined,
      });
      toast('App files saved — running in the sandbox', 'code');
      close();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save app files');
    }
  }

  const activeIcon = active ? iconForExt(fileExt(active.path)) : 'draft';
  const footerProblem = problem ?? validation;

  return (
    <div
      className="veil on"
      onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}
    >
      <div className="modal af-modal" role="dialog" aria-modal="true" aria-label="App files">
        <div className="m-head af-head">
          <span className="msr" style={{ fontSize: 20, color: 'var(--link)' }}>code</span>
          <div className="af-title">
            <b>App files</b>
            <small>{page.t} · in-page sandbox</small>
          </div>
          {dirty && <span className="af-dirty">unsaved</span>}
          <button className="icon-btn" type="button" data-tip="Close" onClick={requestClose}>
            <span className="msr">close</span>
          </button>
        </div>

        <div className="af-body">
          <aside className="af-side">
            <div className="af-side-actions">
              <button
                className="af-tool"
                type="button"
                title="Add a new text file"
                onClick={() => {
                  setAdding(true);
                  setRenaming(null);
                  setNewPath('');
                  setProblem(null);
                  setNotice('');
                }}
              >
                <span className="msr">note_add</span>New
              </button>
              <button
                className="af-tool"
                type="button"
                title="Import local text files (.html, .css, .js, .json, .svg…)"
                disabled={importing}
                onClick={() => importRef.current?.click()}
              >
                <span className="msr">upload</span>{importing ? 'Importing…' : 'Import'}
              </button>
              <input
                ref={importRef}
                type="file"
                multiple
                hidden
                accept={ACCEPT_ATTR}
                onChange={(e) => void onImport(e)}
              />
            </div>

            {adding && (
              <div className="af-add-row">
                <input
                  ref={newFileRef}
                  className="af-path-input"
                  placeholder="e.g. about.html"
                  value={newPath}
                  spellCheck={false}
                  onChange={(e) => { setNewPath(e.target.value); setProblem(null); setNotice(''); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); commitNewFile(); }
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setAdding(false);
                      setNewPath('');
                      setProblem(null);
                    }
                  }}
                />
                <button
                  className="af-tool af-ok"
                  type="button"
                  title="Add file (Enter)"
                  onClick={commitNewFile}
                >
                  <span className="msr">check</span>
                </button>
                <button
                  className="af-tool"
                  type="button"
                  title="Cancel"
                  onClick={() => { setAdding(false); setNewPath(''); setProblem(null); }}
                >
                  <span className="msr">close</span>
                </button>
              </div>
            )}

            <div className="af-list" role="listbox" aria-label="App files">
              {files.length === 0 && !adding && (
                <div className="af-list-empty">No files yet — click New or Import.</div>
              )}
              {files.map((f) => {
                const isActive = active?.path === f.path;
                const isEntry = effectiveEntry === f.path;
                if (renaming === f.path) {
                  return (
                    <div className="af-row on" key={f.path}>
                      <input
                        className="af-rename"
                        autoFocus
                        spellCheck={false}
                        value={renameVal}
                        aria-label={`Rename ${f.path}`}
                        onChange={(e) => { setRenameVal(e.target.value); setProblem(null); setNotice(''); }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); commitRename(); }
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setRenaming(null);
                            setProblem(null);
                          }
                        }}
                        onBlur={() => setRenaming(null)}
                      />
                    </div>
                  );
                }
                return (
                  <div className={'af-row' + (isActive ? ' on' : '')} key={f.path}>
                    <button
                      className="af-row-main"
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      title={f.path}
                      onClick={() => {
                        setActivePath(f.path);
                        setProblem(null);
                        setNotice('');
                      }}
                    >
                      <span className={'msr af-ext ext-' + (fileExt(f.path) || 'other')}>
                        {iconForExt(fileExt(f.path))}
                      </span>
                      <span className="af-name">{f.path}</span>
                      {isEntry && <span className="af-entry-chip">entry</span>}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="af-usage">
              <span>{files.length} / {MAX_APP_FILES} files</span>
              <span>{sizeKb(totalChars)} / {Math.round(MAX_APP_TOTAL_CHARS / 1000)} KB</span>
            </div>
          </aside>

          <section className="af-main">
            {active ? (
              <>
                <div className="af-ed-head">
                  <span className={'msr af-ext ext-' + (fileExt(active.path) || 'other')}>
                    {activeIcon}
                  </span>
                  <b title={active.path}>{active.path}</b>
                  <span className="af-kind">{fileExt(active.path).toUpperCase() || 'FILE'}</span>
                  {effectiveEntry === active.path && (
                    <span className="af-entry-chip">
                      <span className="msr xs">play_arrow</span>entry
                    </span>
                  )}
                  <div className="af-ed-acts">
                    {isHtmlPath(active.path) && effectiveEntry !== active.path && (
                      <button
                        className="af-tool"
                        type="button"
                        title="Run this HTML file as the app's entry"
                        onClick={() => makeEntry(active.path)}
                      >
                        <span className="msr">play_arrow</span>Set entry
                      </button>
                    )}
                    <button
                      className="af-tool"
                      type="button"
                      title="Rename this file"
                      onClick={() => startRename(active.path)}
                    >
                      <span className="msr">edit</span>Rename
                    </button>
                    <button
                      className="af-tool af-del"
                      type="button"
                      title="Delete this file"
                      onClick={() => deleteFile(active.path)}
                    >
                      <span className="msr">delete</span>Delete
                    </button>
                  </div>
                </div>
                <textarea
                  className="af-code"
                  value={active.content}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  wrap="off"
                  aria-label={`Edit ${active.path}`}
                  onChange={(e) => editContent(active.path, e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 's' || e.key === 'Enter')) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
              </>
            ) : (
              <div className="af-empty">
                <span className="msr">code</span>
                <b>No files yet</b>
                <p>
                  Add an HTML file to run, plus any CSS, JS, JSON or SVG files it uses. Click{' '}
                  <b>New</b> to create one or <b>Import</b> text files from your computer.
                </p>
                <button className="btn-sub" type="button" onClick={() => setAdding(true)}>
                  <span className="msr">note_add</span>Add a file
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="af-foot">
          <div className="af-foot-info">
            {footerProblem ? (
              <div className="m-hint err">
                <span className="msr xs">error</span>{footerProblem}
              </div>
            ) : notice ? (
              <div className="m-hint ok">
                <span className="msr xs">check_circle</span>{notice}
              </div>
            ) : files.length === 0 ? (
              <div className="af-run-line">
                <span className="msr xs">shield</span>
                Files run in an opaque-origin sandbox — no access to Loomy&rsquo;s DOM, cookies or data.
              </div>
            ) : effectiveEntry ? (
              <div className="af-run-line">
                <span className="msr xs">play_arrow</span>
                Runs <b>{effectiveEntry}</b> in an opaque-origin sandbox — files save with the page.
                {draft.seeded && !dirty ? ' Starter files are preloaded — save to keep them.' : ''}
              </div>
            ) : htmlCount === 0 ? (
              <div className="m-hint warn">
                <span className="msr xs">warning</span>
                No .html file yet — add one (e.g. index.html) so the app has something to run.
              </div>
            ) : null}
          </div>
          <div className="af-foot-acts">
            <button className="btn-sub" type="button" disabled={save.isPending} onClick={requestClose}>
              Cancel
            </button>
            <button
              className="btn-pri"
              type="button"
              disabled={!!validation || files.length === 0 || save.isPending}
              onClick={() => void submit()}
            >
              <span className="msr">{save.isPending ? 'hourglass_top' : 'play_arrow'}</span>
              {save.isPending ? 'Saving…' : 'Save & run'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
