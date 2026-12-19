/* ============================================================
   appFiles.ts — the tiny virtual file system of in-page
   micro-apps.

   File-based app pages (source === 'files') keep their source
   text in MicroAppEmbed.files, right with the page in the mock
   world. Paths are virtual, relative, forward-slash names like
   'index.html', 'styles.css' or 'lib/utils.js' — they never
   touch the user's disk and are validated before they are ever
   turned into an HTML document by microAppRuntime.ts.

   Shared helpers live here: the allowed text extensions, size
   limits, path validation/normalization, entry resolution, MIME
   types, the starter project and source derivation for old
   snapshots (which only knew URL-based apps).
   ============================================================ */
import type { AppFile, AppSource, MicroAppEmbed } from '../types';

/** Text extensions a file-based app may contain. Binary uploads are
    rejected with a clear message instead of being corrupted by UTF-8. */
export const APP_FILE_EXTENSIONS = [
  'html', 'htm', 'css', 'js', 'mjs', 'json', 'svg', 'txt', 'md', 'xml', 'webmanifest', 'csv',
] as const;

/* Keep well below localStorage's ~5 MB budget: files + app runtime data
   share the browser's per-origin storage with the mock world snapshot. */
export const MAX_APP_FILES = 32;
export const MAX_APP_FILE_CHARS = 150_000;
export const MAX_APP_TOTAL_CHARS = 800_000;
export const MAX_APP_PATH_CHARS = 120;

const EXT_SET = new Set<string>(APP_FILE_EXTENSIONS);

export function fileExt(path: string): string {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function isHtmlPath(path: string): boolean {
  const ext = fileExt(path);
  return ext === 'html' || ext === 'htm';
}

export function isJsPath(path: string): boolean {
  const ext = fileExt(path);
  return ext === 'js' || ext === 'mjs';
}

export function isCssPath(path: string): boolean {
  return fileExt(path) === 'css';
}

export function mimeForPath(path: string): string {
  switch (fileExt(path)) {
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'js':
    case 'mjs':
      return 'text/javascript';
    case 'json':
    case 'webmanifest':
      return 'application/json';
    case 'svg':
      return 'image/svg+xml';
    case 'xml':
      return 'application/xml';
    case 'md':
      return 'text/markdown';
    case 'csv':
      return 'text/csv';
    default:
      return 'text/plain';
  }
}

/** Trim and normalize separators only — validation is separate. */
export function normalizeAppPath(raw: string): string {
  return raw.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\.?\//, '');
}

/** Validate one virtual path; returns a human-readable error or null. */
export function validateAppPath(raw: string): string | null {
  const path = normalizeAppPath(raw);
  if (!path) return 'Enter a file name, e.g. index.html';
  if (path.length > MAX_APP_PATH_CHARS) return `Keep file paths under ${MAX_APP_PATH_CHARS} characters`;
  if (path.endsWith('/')) return 'That is a folder — add a file name with an extension';
  const segments = path.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return 'Paths cannot contain empty, "." or ".." segments';
    if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(seg)) {
      return 'Use letters, numbers, dots, dashes, underscores and "/" for folders';
    }
  }
  const ext = fileExt(path);
  if (!EXT_SET.has(ext)) {
    return `Unsupported file type${ext ? ` ".${ext}"` : ''} — use ${APP_FILE_EXTENSIONS.map((e) => `.${e}`).join(', ')}`;
  }
  return null;
}

/** Validate a whole file set (paths unique/valid, limits respected). */
export function validateAppFiles(files: AppFile[]): string | null {
  if (files.length > MAX_APP_FILES) return `An app can hold at most ${MAX_APP_FILES} files`;
  const seen = new Set<string>();
  let total = 0;
  for (const f of files) {
    const err = validateAppPath(f.path);
    if (err) return `${f.path || 'File'}: ${err}`;
    const path = normalizeAppPath(f.path);
    if (seen.has(path)) return `Duplicate file path: ${path}`;
    seen.add(path);
    if (f.content.length > MAX_APP_FILE_CHARS) {
      return `${path} is too large (max ${Math.round(MAX_APP_FILE_CHARS / 1000)} KB per file)`;
    }
    total += f.content.length;
  }
  if (total > MAX_APP_TOTAL_CHARS) {
    return `The app is too large (max ${Math.round(MAX_APP_TOTAL_CHARS / 1000)} KB across all files)`;
  }
  return null;
}

/** Entry HTML rule: the saved entry if it still exists, else index.html,
    else the first HTML/HTM file, else null (nothing runnable yet). */
export function resolveEntry(files: AppFile[], entry?: string): string | null {
  const html = files.filter((f) => isHtmlPath(f.path));
  if (!html.length) return null;
  if (entry) {
    const wanted = html.find((f) => f.path === entry || f.path === normalizeAppPath(entry));
    if (wanted) return wanted.path;
  }
  return html.find((f) => f.path === 'index.html')?.path ?? html[0].path;
}

/** Derive the source kind for any snapshot, including 0.10.0 pages that
    predate the explicit `source` field. */
export function appSource(app?: MicroAppEmbed): AppSource {
  if (app?.source === 'files') return 'files';
  if (app?.source === 'url') return 'url';
  if (!app?.url && (app?.files?.length ?? 0) > 0) return 'files';
  return 'url';
}

/** Sensible starting content when the user creates a new file in the editor. */
export function defaultFileContent(path: string): string {
  switch (fileExt(path)) {
    case 'html':
    case 'htm':
      return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>New page</title>
</head>
<body>

</body>
</html>
`;
    case 'css':
      return '/* styles */\n';
    case 'js':
    case 'mjs':
      return '// script\n';
    case 'json':
    case 'webmanifest':
      return '{}\n';
    case 'svg':
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>\n';
    default:
      return '';
  }
}

/** The starter project created with every new file-based app. It exercises
    relative CSS/JS inlining and the sandboxed localStorage bridge. */
export function starterAppFiles(): AppFile[] {
  return [
    {
      path: 'index.html',
      content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>My micro-app</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main class="card">
    <span class="tag">Micro-app starter</span>
    <h1>Ready to build</h1>
    <p>Edit <code>index.html</code>, <code>styles.css</code> and <code>app.js</code> in App files. Your changes run live in this sandboxed page.</p>
    <button id="counter" type="button">Clicked 0 times</button>
    <p class="hint">The count is saved in this app's own local storage, isolated from Loomy.</p>
  </main>
  <script src="app.js"></script>
</body>
</html>
`,
    },
    {
      path: 'styles.css',
      content: `:root {
  color-scheme: light;
  --ink: #172b4d;
  --muted: #5e6c84;
  --accent: #0052cc;
  --accent-hi: #0747a6;
  --line: #dfe1e6;
  --soft: #f4f6f8;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink);
  background: linear-gradient(160deg, #f7f9fc 0%, #eef3fb 100%);
}
.card {
  width: min(460px, 100%);
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 28px;
  box-shadow: 0 10px 30px rgba(9, 30, 66, .08);
}
.tag {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .07em;
  text-transform: uppercase;
  color: var(--accent);
  background: #e9f2ff;
  border-radius: 99px;
  padding: 4px 10px;
  margin-bottom: 14px;
}
h1 { font-size: 24px; margin: 0 0 10px; letter-spacing: -.01em; }
p { color: var(--muted); font-size: 14px; line-height: 1.6; margin: 0 0 18px; }
code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12.5px; background: var(--soft); border-radius: 4px; padding: 1px 5px; }
button {
  font: inherit;
  font-weight: 600;
  font-size: 14px;
  color: #fff;
  background: var(--accent);
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  cursor: pointer;
  transition: background .12s;
}
button:hover { background: var(--accent-hi); }
.hint { margin: 16px 0 0; font-size: 12px; color: #8993a4; }
`,
    },
    {
      path: 'app.js',
      content: `(function () {
  var KEY = 'starter-count';
  var count = 0;
  try { count = Number(localStorage.getItem(KEY)) || 0; } catch (err) { /* storage unavailable */ }

  var button = document.getElementById('counter');
  function render() {
    if (button) button.textContent = 'Clicked ' + count + (count === 1 ? ' time' : ' times');
  }
  render();

  if (button) {
    button.addEventListener('click', function () {
      count += 1;
      render();
      try { localStorage.setItem(KEY, String(count)); } catch (err) { /* storage unavailable */ }
    });
  }
})();
`,
    },
  ];
}
