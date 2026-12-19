/* ============================================================
   microAppRuntime.ts — turns an in-page app's virtual files
   into ONE runnable, locked-down HTML document for a sandboxed
   iframe (src = blob: URL, sandbox WITHOUT allow-same-origin).

   WHY A COMPILER
   A file-based app is a little folder: index.html + styles.css +
   app.js (+ optional modules/data). Browsers cannot serve
   relative paths out of localStorage, so at run time we build a
   single HTML document:
     • local <link rel="stylesheet"> → inline <style> (CSS url()
       references to local files become data: URLs)
     • local <script src> → inline <script> (closing tags escaped)
     • ES module imports between local .js/.mjs files are rewritten
       to bare keys mapped by an injected <script type="importmap">
       to data: module URLs — so static AND dynamic relative imports
       work without a bundler
     • local media/SVG references and fetch('data.json') calls are
       served from the embedded virtual file map
     • localStorage / sessionStorage are shimmed (opaque-origin
       frames cannot use the real Storage API); localStorage writes
       are forwarded to the parent (appStorage.ts) per page id

   SECURITY MODEL (primary boundary = opaque origin)
   The iframe is rendered with sandbox="allow-scripts allow-forms
   allow-modals allow-popups" — deliberately NO allow-same-origin,
   NO allow-top-navigation, NO allow-popups-to-escape-sandbox.
   The document therefore gets a unique opaque origin: it cannot
   read Loomy's DOM, localStorage, cookies or JS globals; its
   localStorage is our per-app bridge, not Loomy's.

   Defense in depth injected into the document:
     • CSP meta: default-src 'none'; no frames/objects; base-uri
       'none'; form-action 'none'; scripts/styles/images/fonts may
       load inline/data/blob and external https (Supabase/Firebase
       SDKs, fonts, APIs); connect-src https/wss + localhost dev.
     • Blob URL as document URL: relative URLs can never resolve
       against Loomy's own HTTP origin.
     • <base> elements from the entry HTML are stripped.
     • link rel=noopener not relevant inside frame; referrerPolicy
       no-referrer + credentialless on the iframe (browser support
       permitting) keep cross-origin requests uncredentialed, which
       also blocks cookie-authenticated CSRF-style requests to Loomy.

   The hosted-URL embed path (source === 'url') is untouched and
   still uses AppView's original own-origin sandbox contract.
   ============================================================ */
import type { AppFile } from '../types';
import { fileExt, isCssPath, isHtmlPath, isJsPath, mimeForPath, normalizeAppPath } from './appFiles';
import { APP_STORAGE_LIMITS } from './appStorage';

export interface CompileAppInput {
  pageId: string;
  files: AppFile[];
  entry: string;
  storage: Record<string, string>;
  /** True when the document is opened as a top-level page (new tab)
      instead of inside the opaque-origin iframe. There is no parent
      bridge then, so the localStorage shim persists straight into the
      browser's native localStorage under `loomy-appdata-v1:<pageId>`
      (same key shape the host bridge uses). */
  standalone?: boolean;
}

export interface CompiledApp {
  html: string;
  warnings: string[];
}

/** Message marker the injected runtime uses when talking to AppView. */
export const APP_MSG_SOURCE = 'loomy-app';

/* CSP for file-based apps. Kept permissive enough for real-world
   micro-apps (CDN SDKs for Supabase/Firebase, remote images/fonts)
   while hard-blocking nested frames, objects, <base> hijacking and
   native form navigation. Scripts/styles still run only inside the
   opaque-origin sandbox listed above. */
const APP_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' https: http://localhost:* http://127.0.0.1:* data: blob:",
  "style-src 'unsafe-inline' https: http://localhost:* http://127.0.0.1:* data: blob:",
  'img-src data: blob: https: http://localhost:* http://127.0.0.1:*',
  'font-src data: blob: https: http://localhost:* http://127.0.0.1:*',
  'media-src data: blob: https: http://localhost:* http://127.0.0.1:*',
  'connect-src https: wss: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*',
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

function toDataUrl(mime: string, content: string): string {
  return `data:${mime};base64,${base64Utf8(content)}`;
}

/** Safe JSON for embedding inside a <script> raw-text element. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeScriptClose(src: string): string {
  return src.replace(/<\/script/gi, '<\\/script');
}

function escapeStyleClose(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

/** True for URLs the browser should resolve normally (external/data/etc.). */
function isExternalRef(ref: string): boolean {
  const r = ref.trim();
  if (!r) return true;
  if (r.startsWith('#') || r.startsWith('//')) return true;
  return /^[a-z][a-z0-9+.-]*:/i.test(r);
}

/** Resolve a relative/root-absolute reference against a virtual path. */
function resolveVirtualPath(fromPath: string, ref: string): string | null {
  const clean = ref
    .trim()
    .split('#')[0]
    .split('?')[0]
    .replace(/\\/g, '/');
  if (!clean) return null;
  const baseDir = fromPath.includes('/') ? fromPath.slice(0, fromPath.lastIndexOf('/')) : '';
  const segments = clean.startsWith('/')
    ? clean.slice(1).split('/')
    : [...(baseDir ? baseDir.split('/') : []), ...clean.split('/')];
  const out: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!out.length) return null;
      out.pop();
    } else {
      out.push(seg);
    }
  }
  return out.length ? out.join('/') : null;
}

function resolveExisting(
  fromPath: string,
  ref: string,
  fileMap: Map<string, AppFile>,
  jsFallback = false,
): string | null {
  const direct = resolveVirtualPath(fromPath, ref);
  if (!direct) return null;
  if (fileMap.has(direct)) return direct;
  if (jsFallback && fileExt(direct) === '') {
    for (const ext of ['.js', '.mjs']) {
      if (fileMap.has(direct + ext)) return direct + ext;
    }
  }
  return null;
}

/** Rewrite relative static/dynamic module specifiers to bare keys the
    injected import map resolves to data: module URLs. */
function rewriteModuleSpecifiers(
  src: string,
  fromPath: string,
  fileMap: Map<string, AppFile>,
  warnings: Set<string>,
): string {
  const mapSpec = (spec: string): string => {
    if (isExternalRef(spec)) return spec;
    const direct = resolveVirtualPath(fromPath, spec);
    if (!direct) return spec;
    const found = resolveExisting(fromPath, spec, fileMap, true);
    if (!found) {
      warnings.add(`Missing module "${spec}" imported from ${fromPath}`);
      return `@loomy-app/${direct}`;
    }
    return `@loomy-app/${found}`;
  };

  let out = src.replace(
    /(\b(?:import|export)\b[^;'"`]*?\bfrom\s*)(['"])([^'"\r\n]+)\2/g,
    (_m, prefix: string, quote: string, spec: string) => `${prefix}${quote}${mapSpec(spec)}${quote}`,
  );
  out = out.replace(
    /(\bimport\s*)(['"])([^'"\r\n]+)\2/g,
    (_m, prefix: string, quote: string, spec: string) => `${prefix}${quote}${mapSpec(spec)}${quote}`,
  );
  out = out.replace(
    /(\bimport\s*\(\s*)(['"])([^'"\r\n]+)\2/g,
    (_m, prefix: string, quote: string, spec: string) => `${prefix}${quote}${mapSpec(spec)}${quote}`,
  );
  return out;
}

/** Rewrite relative url(...) references inside CSS to data: URLs. */
function rewriteCssUrls(
  css: string,
  cssPath: string,
  fileMap: Map<string, AppFile>,
  warnings: Set<string>,
): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, _quote: string, ref: string) => {
    const raw = ref.trim();
    if (!raw || raw.startsWith('#') || isExternalRef(raw)) return match;
    const found = resolveExisting(cssPath, raw, fileMap);
    if (!found) {
      warnings.add(`Missing file "${raw}" referenced from ${cssPath}`);
      return match;
    }
    const file = fileMap.get(found)!;
    return `url("${toDataUrl(mimeForPath(found), file.content)}")`;
  });
}

/** Small runtime injected at the top of <head>, BEFORE user scripts.
    Kept as plain ES5-ish JS with no template placeholders of its own. */
function buildBootstrapScript(
  pageId: string,
  entryPath: string,
  storage: Record<string, string>,
  virtualFiles: Record<string, { content: string; mime: string }>,
  standalone: boolean,
): string {
  const cfg = jsonForScript({
    appId: pageId,
    entry: entryPath,
    initial: storage,
    files: virtualFiles,
    standalone,
    limits: APP_STORAGE_LIMITS,
  });
  return `(function () {
  'use strict';
  var CFG = ${cfg};
  var APP_ID = CFG.appId;
  var STANDALONE = !!CFG.standalone;

  /* Capture the real Storage before the shim replaces window.localStorage.
     In standalone tabs (opened outside the sandbox) there is no parent
     bridge to persist to, so the shim writes straight to the browser's
     localStorage under the same per-page key the host uses. */
  var NATIVE_LOCAL = null;
  try { NATIVE_LOCAL = window.localStorage; } catch (err) {}
  var DIRECT_KEY = 'loomy-appdata-v1:' + APP_ID;
  function readDirect() {
    if (!NATIVE_LOCAL) return null;
    try {
      var raw = NATIVE_LOCAL.getItem(DIRECT_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Object.prototype.toString.call(parsed) === '[object Object]') {
        var out = {};
        for (var k in parsed) {
          if (Object.prototype.hasOwnProperty.call(parsed, k)) out[k] = String(parsed[k]);
        }
        return out;
      }
    } catch (err) {}
    return null;
  }
  /* Standalone persistence mirrors the parent's applyAppStorageOp limits:
     a key/value/total over budget is simply not persisted (the in-memory
     shim still sees it for this session, exactly like the iframe bridge). */
  var directSaved = STANDALONE ? readDirect() : null;
  var directData = directSaved || {};
  function persistDirect(op, key, value) {
    if (!NATIVE_LOCAL) return;
    try {
      if (op === 'clear') {
        directData = {};
        NATIVE_LOCAL.removeItem(DIRECT_KEY);
        return;
      }
      if (op === 'remove') {
        if (!Object.prototype.hasOwnProperty.call(directData, key)) return;
        delete directData[key];
      } else if (op === 'set') {
        if (value.length > CFG.limits.maxValueChars) return;
        var total = 0;
        for (var k in directData) {
          if (Object.prototype.hasOwnProperty.call(directData, k) && k !== key) {
            total += k.length + directData[k].length;
          }
        }
        if (total + key.length + value.length > CFG.limits.maxTotalChars) return;
        directData[key] = value;
      } else {
        return;
      }
      NATIVE_LOCAL.setItem(DIRECT_KEY, JSON.stringify(directData));
    } catch (err) {}
  }

  function dirOf(p) {
    var i = p.lastIndexOf('/');
    return i < 0 ? '' : p.slice(0, i);
  }
  var BASE_DIR = dirOf(CFG.entry);

  function resolvePath(raw) {
    var clean = String(raw).split('#')[0].split('?')[0].split(String.fromCharCode(92)).join('/');
    if (!clean) return null;
    if (clean.indexOf('//') === 0) return null;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(clean)) return null;
    var parts;
    if (clean.charAt(0) === '/') parts = clean.slice(1).split('/');
    else parts = (BASE_DIR ? BASE_DIR.split('/') : []).concat(clean.split('/'));
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (!out.length) return null;
        out.pop();
      } else {
        out.push(seg);
      }
    }
    return out.length ? out.join('/') : null;
  }

  /* ---------- virtual fetch for local data files ---------- */
  var VIRTUAL = CFG.files;
  var nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var raw = null;
      if (typeof input === 'string') raw = input;
      else if (input && typeof input.url === 'string') raw = input.url;
      if (raw) {
        var p = resolvePath(raw);
        if (p && Object.prototype.hasOwnProperty.call(VIRTUAL, p)) {
          var meta = VIRTUAL[p];
          var method = init && init.method ? String(init.method).toUpperCase() : 'GET';
          var body = method === 'HEAD' ? null : meta.content;
          if (typeof Response === 'function') {
            return Promise.resolve(new Response(body, {
              status: 200,
              headers: { 'Content-Type': meta.mime }
            }));
          }
        }
      }
      return nativeFetch(input, init);
    };
  }

  /* ---------- sandboxed localStorage / sessionStorage shim ---------- */
  function makeStorage(initial, persist) {
    var map = Object.create(null);
    function reset() { map = Object.create(null); }
    function seed(src) {
      reset();
      if (src) {
        for (var k in src) {
          if (Object.prototype.hasOwnProperty.call(src, k)) map[k] = String(src[k]);
        }
      }
    }
    seed(initial);
    function keys() { return Object.keys(map); }
    function notify(op, key, value) {
      if (!persist) return;
      if (STANDALONE) {
        if (op === 'clear') persistDirect('clear');
        else if (typeof key === 'string' && key.length > 0 && key.length <= CFG.limits.maxKeyChars) {
          persistDirect(op, key, value);
        }
        return;
      }
      try {
        window.parent.postMessage({
          source: 'loomy-app',
          appId: APP_ID,
          type: 'storage',
          op: op,
          key: key,
          value: value
        }, '*');
      } catch (err) {}
    }
    var base = {};
    function hidden(name, fn) {
      Object.defineProperty(base, name, {
        value: fn,
        writable: true,
        enumerable: false,
        configurable: true
      });
    }
    hidden('getItem', function (key) {
      key = String(key);
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    });
    hidden('setItem', function (key, value) {
      key = String(key);
      value = String(value);
      map[key] = value;
      notify('set', key, value);
    });
    hidden('removeItem', function (key) {
      key = String(key);
      if (Object.prototype.hasOwnProperty.call(map, key)) {
        delete map[key];
        notify('remove', key);
      }
    });
    hidden('clear', function () {
      reset();
      notify('clear');
    });
    hidden('key', function (i) {
      var ks = keys();
      var idx = Number(i) | 0;
      return idx >= 0 && idx < ks.length ? ks[idx] : null;
    });
    Object.defineProperty(base, 'length', {
      get: function () { return keys().length; },
      enumerable: false,
      configurable: true
    });
    /* Proxy so Object.keys(localStorage), for..in and localStorage.foo
       behave like the real Storage object (methods stay non-enumerable). */
    var store = base;
    if (typeof Proxy === 'function') {
      var methodNames = { getItem: 1, setItem: 1, removeItem: 1, clear: 1, key: 1, length: 1 };
      store = new Proxy(base, {
        get: function (target, prop, receiver) {
          if (typeof prop === 'string' && !methodNames[prop] && Object.prototype.hasOwnProperty.call(map, prop)) {
            return map[prop];
          }
          return Reflect.get(target, prop, receiver);
        },
        set: function (target, prop, value) {
          if (typeof prop === 'symbol' || methodNames[prop]) return true;
          var k = String(prop);
          var v = String(value);
          map[k] = v;
          notify('set', k, v);
          return true;
        },
        has: function (target, prop) {
          if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(map, prop)) return true;
          return Reflect.has(target, prop);
        },
        deleteProperty: function (target, prop) {
          if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(map, prop)) {
            delete map[prop];
            notify('remove', prop);
            return true;
          }
          return true;
        },
        ownKeys: function (target) {
          var out = Object.keys(map);
          var own = Reflect.ownKeys(target);
          for (var i = 0; i < own.length; i++) {
            if (out.indexOf(own[i]) < 0) out.push(own[i]);
          }
          return out;
        },
        getOwnPropertyDescriptor: function (target, prop) {
          if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(map, prop)) {
            return { value: map[prop], writable: true, enumerable: true, configurable: true };
          }
          return Reflect.getOwnPropertyDescriptor(target, prop);
        }
      });
    }
    return { store: store, reset: reset, seed: seed };
  }

  var initialLocal = directSaved || CFG.initial;
  var localBox = makeStorage(initialLocal, true);
  var sessionBox = makeStorage(null, false);

  function installStorage(name, box) {
    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get: function () { return box.store; }
      });
    } catch (err) {}
    var ok = false;
    try { ok = window[name] === box.store; } catch (err) {}
    if (!ok) {
      try {
        Object.defineProperty(Object.getPrototypeOf(window), name, {
          configurable: true,
          get: function () { return box.store; }
        });
      } catch (err) {}
    }
  }
  installStorage('localStorage', localBox);
  installStorage('sessionStorage', sessionBox);

  window.addEventListener('message', function (e) {
    if (STANDALONE || e.source !== window.parent) return;
    var d = e.data;
    if (!d || d.source !== 'loomy-host' || d.appId !== APP_ID) return;
    if (d.type === 'storage-clear') localBox.reset();
    if (d.type === 'storage-seed') localBox.seed(d.data || {});
  });

  /* ---------- runtime error reporting to the host ---------- */
  function reportError(message, extra) {
    var msg = String(message == null ? 'Unknown error' : message).slice(0, 500);
    var where = String((extra && extra.where) || '').slice(0, 200);
    var line = (extra && extra.line) || 0;
    if (STANDALONE) {
      /* No parent to tell: show a small overlay bar in the app's own tab. */
      try {
        var bar = document.getElementById('__loomy-standalone-error');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = '__loomy-standalone-error';
          bar.setAttribute('style', 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;background:#ffebe6;color:#ae2a19;border:1px solid #ffbdad;border-radius:8px;padding:8px 12px;font:12px/1.45 system-ui,-apple-system,sans-serif;white-space:pre-wrap;word-break:break-word;box-shadow:0 4px 16px rgba(9,30,66,.18)');
          (document.body || document.documentElement).appendChild(bar);
        }
        var suffix = where ? ' (' + where + (line ? ':' + line : '') + ')' : line ? ' (line ' + line + ')' : '';
        bar.textContent = 'Runtime error: ' + msg + suffix;
      } catch (err) {}
      return;
    }
    try {
      window.parent.postMessage({
        source: 'loomy-app',
        appId: APP_ID,
        type: 'runtime-error',
        message: String(message == null ? 'Unknown error' : message).slice(0, 500),
        where: String((extra && extra.where) || '').slice(0, 200),
        line: (extra && extra.line) || 0
      }, '*');
    } catch (err) {}
  }
  window.addEventListener('error', function (e) {
    if (e && e.target && e.target !== window && e.target.tagName) {
      var t = e.target;
      var src = t.currentSrc || t.getAttribute('src') || t.getAttribute('href') || '';
      reportError('Failed to load ' + String(t.tagName).toLowerCase() + (src ? ': ' + src : ''), { where: src });
      return;
    }
    reportError((e && e.message) || 'Script error', {
      where: (e && e.filename) || '',
      line: (e && e.lineno) || 0
    });
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    var msg = r && r.message ? r.message : String(r == null ? 'Unhandled promise rejection' : r);
    reportError(msg, {});
  });
})();`;
}

export function compileMicroApp({ pageId, files, entry, storage, standalone }: CompileAppInput): CompiledApp {
  const normalized: AppFile[] = files.map((f) => ({ path: normalizeAppPath(f.path), content: f.content }));
  const fileMap = new Map(normalized.map((f) => [f.path, f]));
  const entryPath = normalizeAppPath(entry);
  const entryFile = fileMap.get(entryPath);
  if (!entryFile || !isHtmlPath(entryPath)) {
    throw new Error('Entry HTML file not found');
  }

  const warnings = new Set<string>();
  const doc = new DOMParser().parseFromString(entryFile.content, 'text/html');

  /* strip user <base> tags — the document's base is its blob: URL, and
     our CSP base-uri 'none' blocks new ones */
  doc.querySelectorAll('base').forEach((el) => el.remove());

  /* ---------- inline local stylesheets + local icons ---------- */
  doc.querySelectorAll('link').forEach((link) => {
    const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
    const href = (link.getAttribute('href') ?? '').trim();
    if (!href || isExternalRef(href)) return;
    if (!rel.includes('stylesheet') && !rel.includes('icon')) return;
    const found = resolveExisting(entryPath, href, fileMap);
    if (!found) {
      warnings.add(`Missing file "${href}" referenced from ${entryPath}`);
      if (rel.includes('stylesheet')) link.remove();
      return;
    }
    const file = fileMap.get(found)!;
    if (rel.includes('stylesheet')) {
      if (!isCssPath(found)) {
        warnings.add(`Stylesheet "${href}" must be a .css file`);
        link.remove();
        return;
      }
      const style = doc.createElement('style');
      const media = link.getAttribute('media');
      if (media) style.setAttribute('media', media);
      style.textContent = escapeStyleClose(rewriteCssUrls(file.content, found, fileMap, warnings));
      link.replaceWith(style);
    } else {
      link.setAttribute('href', toDataUrl(mimeForPath(found), file.content));
    }
  });

  /* ---------- inline <style> blocks: rewrite relative url(...) ---------- */
  doc.querySelectorAll('style').forEach((style) => {
    style.textContent = escapeStyleClose(rewriteCssUrls(style.textContent ?? '', entryPath, fileMap, warnings));
  });

  /* ---------- inline local scripts + rewrite module imports ---------- */
  doc.querySelectorAll('script').forEach((script) => {
    const type = (script.getAttribute('type') ?? '').trim().toLowerCase();
    const isModule = type === 'module';
    const src = (script.getAttribute('src') ?? '').trim();
    if (src) {
      if (isExternalRef(src)) return; // CDN / external script stays as authored
      const found = resolveExisting(entryPath, src, fileMap, true);
      if (!found) {
        warnings.add(`Missing script "${src}" referenced from ${entryPath}`);
        script.remove();
        return;
      }
      if (!isJsPath(found)) {
        warnings.add(`Script "${src}" must be a .js or .mjs file`);
        script.remove();
        return;
      }
      const file = fileMap.get(found)!;
      let code = file.content;
      if (isModule) code = rewriteModuleSpecifiers(code, found, fileMap, warnings);
      const el = doc.createElement('script');
      if (isModule) el.setAttribute('type', 'module');
      el.textContent = escapeScriptClose(code);
      script.replaceWith(el);
    } else if (isModule) {
      const code = rewriteModuleSpecifiers(script.textContent ?? '', entryPath, fileMap, warnings);
      script.textContent = escapeScriptClose(code);
    }
  });

  /* ---------- local media / SVG references → data: URLs ---------- */
  const urlAttrs: Array<[string, string]> = [
    ['img', 'src'],
    ['source', 'src'],
    ['video', 'poster'],
    ['audio', 'src'],
    ['input', 'src'],
  ];
  for (const [tag, attr] of urlAttrs) {
    doc.querySelectorAll(`${tag}[${attr}]`).forEach((el) => {
      const raw = (el.getAttribute(attr) ?? '').trim();
      if (!raw || isExternalRef(raw)) return;
      const found = resolveExisting(entryPath, raw, fileMap);
      if (!found) {
        warnings.add(`Missing file "${raw}" referenced from ${entryPath}`);
        return;
      }
      const file = fileMap.get(found)!;
      el.setAttribute(attr, toDataUrl(mimeForPath(found), file.content));
    });
  }

  /* ---------- import map for every local JS module ---------- */
  const loomyImports: Record<string, string> = {};
  for (const file of normalized) {
    if (!isJsPath(file.path)) continue;
    const code = rewriteModuleSpecifiers(file.content, file.path, fileMap, warnings);
    loomyImports[`@loomy-app/${file.path}`] = `data:text/javascript;base64,${base64Utf8(code)}`;
  }

  const userImports: Record<string, unknown> = {};
  let userScopes: Record<string, unknown> | undefined;
  let hadUserImportMap = false;
  doc.querySelectorAll('script[type="importmap"]').forEach((script) => {
    hadUserImportMap = true;
    try {
      const parsed = JSON.parse(script.textContent ?? '') as {
        imports?: Record<string, unknown>;
        scopes?: Record<string, unknown>;
      };
      if (parsed && typeof parsed === 'object') {
        if (parsed.imports && typeof parsed.imports === 'object') Object.assign(userImports, parsed.imports);
        if (parsed.scopes && typeof parsed.scopes === 'object') userScopes = { ...(userScopes ?? {}), ...parsed.scopes };
      }
    } catch {
      /* malformed user import map — ignore and continue with ours */
    }
    script.remove();
  });

  /* ---------- inject runtime at the very top of <head> ---------- */
  const head = doc.head;
  const virtualFiles: Record<string, { content: string; mime: string }> = {};
  for (const f of normalized) virtualFiles[f.path] = { content: f.content, mime: mimeForPath(f.path) };

  const additions: Element[] = [];
  if (!doc.querySelector('meta[charset]')) {
    const charset = doc.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    additions.push(charset);
  }
  const csp = doc.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute('content', APP_CSP);
  additions.push(csp);

  const bootstrap = doc.createElement('script');
  bootstrap.textContent = buildBootstrapScript(pageId, entryPath, storage, virtualFiles, !!standalone);
  additions.push(bootstrap);

  if (hadUserImportMap || Object.keys(loomyImports).length > 0) {
    const importMap: Record<string, unknown> = { imports: { ...userImports, ...loomyImports } };
    if (userScopes) importMap.scopes = userScopes;
    const mapScript = doc.createElement('script');
    mapScript.setAttribute('type', 'importmap');
    mapScript.textContent = jsonForScript(importMap);
    additions.push(mapScript);
  }

  const refNode = head.firstChild;
  for (const node of additions) head.insertBefore(node, refNode);

  return {
    html: `<!doctype html>\n${doc.documentElement.outerHTML}`,
    warnings: [...warnings],
  };
}
