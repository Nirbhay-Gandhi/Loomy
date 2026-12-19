/* ============================================================
   codeHighlight.ts — published-page syntax highlighting.

   BlockNote's editor extension highlights code while editing, but its
   portable HTML export intentionally contains plain <pre><code> text.
   This module highlights the DECORATED VIEW DOM only (never the saved
   HTML), reusing the Shiki packages already shipped with the editor.
   Languages load once, on demand, and the highlighter is cached.
   ============================================================ */
import { createHighlighterCore } from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
import type { HighlighterCore } from '@shikijs/types';
import { LOOMY_LANGUAGES } from '../loomy-editor/blocks/languages';

type LangModule = { default: unknown[] };

/* Explicit loaders keep Vite's production bundling deterministic. */
const LOADERS: Record<string, () => Promise<LangModule>> = {
  typescript: () => import('@shikijs/langs-precompiled/typescript'),
  javascript: () => import('@shikijs/langs-precompiled/javascript'),
  python: () => import('@shikijs/langs-precompiled/python'),
  java: () => import('@shikijs/langs-precompiled/java'),
  c: () => import('@shikijs/langs-precompiled/c'),
  cpp: () => import('@shikijs/langs-precompiled/cpp'),
  csharp: () => import('@shikijs/langs-precompiled/csharp'),
  go: () => import('@shikijs/langs-precompiled/go'),
  rust: () => import('@shikijs/langs-precompiled/rust'),
  ruby: () => import('@shikijs/langs-precompiled/ruby'),
  php: () => import('@shikijs/langs-precompiled/php'),
  swift: () => import('@shikijs/langs-precompiled/swift'),
  kotlin: () => import('@shikijs/langs-precompiled/kotlin'),
  scala: () => import('@shikijs/langs-precompiled/scala'),
  dart: () => import('@shikijs/langs-precompiled/dart'),
  sql: () => import('@shikijs/langs-precompiled/sql'),
  html: () => import('@shikijs/langs-precompiled/html'),
  css: () => import('@shikijs/langs-precompiled/css'),
  json: () => import('@shikijs/langs-precompiled/json'),
  yaml: () => import('@shikijs/langs-precompiled/yaml'),
  xml: () => import('@shikijs/langs-precompiled/xml'),
  markdown: () => import('@shikijs/langs-precompiled/markdown'),
  bash: () => import('@shikijs/langs-precompiled/bash'),
  powershell: () => import('@shikijs/langs-precompiled/powershell'),
  dockerfile: () => import('@shikijs/langs-precompiled/dockerfile'),
  graphql: () => import('@shikijs/langs-precompiled/graphql'),
  toml: () => import('@shikijs/langs-precompiled/toml'),
  diff: () => import('@shikijs/langs-precompiled/diff'),
  r: () => import('@shikijs/langs-precompiled/r'),
  matlab: () => import('@shikijs/langs-precompiled/matlab'),
  perl: () => import('@shikijs/langs-precompiled/perl'),
  lua: () => import('@shikijs/langs-precompiled/lua'),
  haskell: () => import('@shikijs/langs-precompiled/haskell'),
  latex: () => import('@shikijs/langs-precompiled/latex'),
};

const CANONICAL = new Map<string, string>();
Object.entries(LOOMY_LANGUAGES).forEach(([id, meta]) => {
  CANONICAL.set(id.toLowerCase(), id);
  meta.aliases?.forEach((alias) => CANONICAL.set(alias.toLowerCase(), id));
});

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [theme, modules] = await Promise.all([
        import('@shikijs/themes/github-light'),
        Promise.all(Object.values(LOADERS).map((load) => load())),
      ]);
      return createHighlighterCore({
        themes: [theme.default],
        langs: modules.flatMap((m) => m.default) as any,
        engine: createJavaScriptRegexEngine(),
      });
    })().catch((err) => {
      highlighterPromise = null;
      throw err;
    });
  }
  return highlighterPromise;
}

/** Highlight every new code block below root. Existing prototype spans are
    left alone; unsupported languages safely keep their plain text. */
export async function highlightCodeBlocks(root: HTMLElement): Promise<void> {
  const codes = Array.from(root.querySelectorAll<HTMLElement>('.codeblk pre > code'))
    .filter((code) => !code.dataset.loomyHighlighted && !code.querySelector('span'));
  if (!codes.length) return;
  const highlighter = await getHighlighter();
  for (const code of codes) {
    if (!code.isConnected) continue;
    const pre = code.closest('pre');
    const raw = (
      pre?.getAttribute('data-language') ||
      code.getAttribute('data-language') ||
      code.className.match(/language-([\w+-]+)/)?.[1] ||
      'text'
    ).toLowerCase();
    const lang = CANONICAL.get(raw) || raw;
    if (lang === 'text' || !LOADERS[lang]) {
      code.dataset.loomyHighlighted = 'plain';
      continue;
    }
    try {
      const html = highlighter.codeToHtml(code.textContent ?? '', {
        lang,
        theme: 'github-light',
      });
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const highlighted = parsed.querySelector('code')?.innerHTML;
      if (highlighted && code.isConnected) {
        code.innerHTML = highlighted;
        code.dataset.loomyHighlighted = 'shiki';
      }
    } catch {
      code.dataset.loomyHighlighted = 'plain';
    }
  }
}
