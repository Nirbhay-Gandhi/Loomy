# Module 01 - Foundation: theme, tokens, spinner, boot gate, icon font, package

Goal: the visual base everything else builds on. After this module the app (otherwise unchanged) boots behind a spinner, has a light and a dark colour system, and uses a self-hosted icon font. Nothing else changes yet.

Files: `web/package.json`, `web/index.html`, `web/src/main.tsx`, `web/src/styles/tokens.css`, `web/src/styles/shared.css`
(one block appended), `web/src/lib/theme.ts` (new), `web/src/components/ui/Spinner.tsx` (new),
`web/scripts/subset-icon-font.py` (new), `web/public/fonts/material-symbols-rounded.woff2` (new, binary - see 6).
## 1. `web/package.json` - replace the whole file with exactly this
(Only the version and the dependencies changed. Then run `npm install` in `web/`.)
```json
{
  "name": "loomy-web",
  "private": true,
  "version": "0.45.1",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@blocknote/code-block": "^0.57.1",
    "@blocknote/core": "^0.57.1",
    "@blocknote/mantine": "^0.57.1",
    "@blocknote/react": "^0.57.1",
    "@shikijs/core": "^4.6.1",
    "@shikijs/engine-javascript": "^4.6.1",
    "@shikijs/langs-precompiled": "^4.6.1",
    "@shikijs/themes": "^4.6.1",
    "@tanstack/react-query": "^5.108.4",
    "dompurify": "^3.5.1",
    "marked": "^18.4.1",
"pdf-lib": "^1.17.1",
    "pdfjs-dist": "5.4.296",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "react-pdf": "^10.5.0",
    "react-router-dom": "^7.18.7",
    "zustand": "^5.1.0"
  },
  "devDependencies": {
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.1",
    "typescript": "^7.0.2",
    "vite": "^8.4.1"
  }
}

## 2. `web/index.html` - replace the whole file with exactly this
(The icon font is no longer loaded from Google; no web font at all for text; theme is applied before first paint; a boot screen `#boot` hides the app until `main.tsx` adds class `ready` to `<html>`.)
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
<script>
/* apply the saved theme before first paint (see src/lib/theme.ts) */
try {
  var t = localStorage.getItem('loomy-theme');
  var d = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
} catch (e) {}
</script>
<title>Loomy - Weaving notes and apps together</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%238A7CFF'/%3E%3Cstop offset='1' stop-color='%233C08CFF'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='256' height='256' rx='60' fill='url(%23g)'/%3E%3Crect x='48' y='40' width='160' height='176' rx='28' fill='%23fff'/%3E%3Ccircle cx='104' cy='92' r='9' fill='%232D2A4A'/%3E%3Ccircle cx='152' cy='92' r='9' fill='%232D2A4A'/%3E%3Cpath d='M116 110 Q128 124 140 110' fill='none' stroke='%232D2A4A' stroke-width='5' stroke-linecap='round'/%3E%3Cg stroke-width='14' stroke-linecap='round' fill='none'%3E%3Cline x1='66' y1='160' x2='190' y2='160' stroke='%238E7BFF'/%3E%3Cline x1='66' y1='182' x2='190' y2='182' stroke='%234DA3FF'/%3E%3Cline x1='88' y1='138' x2='88' y2='200' stroke='%23FF8FB1'/%3E%3Cline x1='128' y1='138' x2='128' y2='200' stroke='%23FFC857'/%3E%3Cline x1='168' y1='138' x2='168' y2='200' stroke='%235EE0C0'/%3E%3C/g%3E%3C/svg%3E" />
<!-- Text uses the operating system's UI font (Segoe UI / San Francisco,
     Confluence), so no web font is loaded for it. Icons are
     Material Symbols Rounded via "ligatures": writing the name grid_view
     inside a .msr span renders the glyph. -->

<!-- The icon font is self-hosted (public/fonts, @font-face in styles/tokens.css) - no third-party request on the
     critical path. Preloaded so it starts downloading with the page. -->
<link rel="preload" href="/fonts/material-symbols-rounded.woff2" as="font" type="font/woff2" crossorigin />
<style>
  /* boot screen: the app stays hidden until the icon font is ready (see main.tsx) */
  html:not(.ready) #root { visibility: hidden }
  #boot { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: #fff; z-index:
  99999 }
  html[data-theme="dark"] #boot { background: #1d2125 }
  #boot i { width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; border: 3px solid #dfe1e6; border-top-color:
  #0052cc; animation: boot-spin .8s linear infinite }
  html[data-theme="dark"] #boot i { border-color: #3b444c; border-top-color: #6cabff }
  @keyframes boot-spin { to { transform: rotate(360deg) } }
</style>
</head>
<body>
  <div id="boot" aria-hidden="true"><i></i></div>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
```

## 3. `web/src/styles/tokens.css` - replace the whole file with exactly this
This is the single source of truth for colours. Structure: light tokens in `:root` -> a generated block of "palette literal" tokens `--c-bg-...` / `--c-tx-...` / `--c-bd-...` (light values = the colours the stylesheets hard-code today; module 14 makes the other CSS files use them) -> the dark theme inside `@media screen { html[data-theme="dark"] { ... } }` (so printing stays light) -> base styles, icon font `@font-face`, `.msr` icon class, etc.

```css
/* ========================================================
   tokens.css - design tokens + base styles
   Copied 1:1 from the prototype (GLM_v4.html). This file is the
   single source of truth for colors, fonts, radii and shadows.
   Every other CSS file builds on these variables.
   ======================================================== */

:root {
  --bg: #ffffff;                 /* page + content surface */
  --bg-sub: #f7f8f9;             /* subtle raised: table headers, inputs */
  --side-bg: #fafbfc;           /* workspace sidebar */
  --hover: #f1f2f4;             /* hover surface */
  --border: #dfe1e6;
  --border-soft: #ebecf0;

  --text: #172b4d;               /* primary text */
  --text-2: #5e6c84;             /* secondary text */
  --text-3: #8993a4;             /* muted text, placeholders */
  --link: #0052cc; --link-hi: #0065ff; /* Confluence blue */
  --sel: #deebff;                /* selected sidebar row / active chip */

  --blue-bg: #e9f2ff;
  --btn: #0052cc; --btn-hi: #0065ff; --btn-act: #0747a6;
  --purple: #5e4db2; --purple-bg: #eae6ff; --purple-bd: #d3ccf2;
  --ok: #00875a; --ok-bg: #e3fcef; --ok-bd: #a7f3d0;
  --warn: #ff991f; --warn-bg: #fff7e6; --warn-bd: #ffe380;
  --bad: #de350b; --bad-bg: #ffebf0; --bad-bd: #ffbdad;
  --teal: #008da6; --teal-bg: #e6fcff; --teal-bd: #b3f0ff;
  --code-bg: #f7f8fa;
 --surface: #ffffff;

--bad-solid: ■#de350b;            /* red FILL that carries white text (danger button) */
--pane-bg: □#eceef2;            /* the area around a document: PDF reader pane */
--sel-bg: □#cfe0ff;            /* text selection */
--scroll: □#d3d9e0; --scroll-hi: ■#b3bcc7;

/* ---- palette literals: every colour the stylesheets used to hard-code, now a token.
   Light values are the ORIGINAL literals (so light mode is unchanged); the dark block below
   gives each its dark counterpart. Never write a raw colour in a rule - add/use a token. ---- */
--c-bd-0052cc: ■#0052cc;
--c-bd-7a869a: ■#7a869a;
--c-bd-8fb7f5: □#8fb7f5;
--c-bd-a8c7f7: □#a8c7f7;
--c-bd-a9306618: □rgba(9, 30, 66, .18);
--c-bd-a9b4c4: □#a9b4c4;
--c-bd-b3bac5: □#b3bac5;
--c-bd-b3bcc7: □#b3bcc7;
--c-bd-b3c3f0: □#b3c3f0;
--c-bd-c1c9d2: □#c1c9d2;
--c-bd-c4dbff: □#c4dbff;
--c-bd-cde0ff: □#cde0ff;
--c-bd-f1c0b3: □#f1c0b3;
--c-bd-f4f5f7: □#f4f5f7;
--c-bg-0052cc: ■#0052cc;
--c-bg-008da6: ■#008da6;
--c-bg-0747a6: ■#0747a6;
--c-bg-0a2c66: ■#0a2c66;
--c-bg-172b4d: ■#172b4d;
--c-bg-2c3e5d: ■#2c3e5d;
--c-bg-a1210222807: rgba(12, 102, 228, .07);
--c-bg-a2552552550: rgba(255, 255, 255, 0);
--c-bg-a25525525506: rgba(255, 255, 255, 0.6);
--c-bg-a2552552557: rgba(255, 255, 255, .7);
--c-bg-a25525525594: rgba(255, 255, 255, .94);
--c-bg-a9306608: rgba(9, 30, 66, .08);
--c-bg-a9306625: rgba(9, 30, 66, .25);
--c-bg-a930664: rgba(9, 30, 66, .4);
--c-bg-b3bcc7: #b3bcc7;
--c-bg-bf2600: #bf2600;
--c-bg-cfe0ff: #cfe0ff;
--c-bg-d3d9e0: #d3d9e0;
--c-bg-d6e6ff: #d6e6ff;
--c-bg-dcfff1: #dcfff1;
--c-bg-e4e7ec: #e4e7ec;
--c-bg-e5e7ea: #e5e7ea;
--c-bg-e6fcff: #e6fcff;
--c-bg-e8eaee: #e8eaee;
--c-bg-eaeef4: #eaeef4;
--c-bg-eaf6f0: #eaf6f0;
--c-bg-f4f5f7: #f4f5f7;
--c-bg-f5f6f8: #f5f6f8;
--c-bg-f6f7f9: #f6f7f9;
--c-bg-f6f8fa: #f6f8fa;
--c-bg-f7f8fa: #f7f8fa;
--c-bg-ffc53d: #ffc53d;
--c-bg-ffdfd8: #ffdfd8;
--c-bg-ffe3ee: #ffe3ee;
--c-bg-ffe58a: #ffe58a;
--c-bg-ffebe6: #ffebe6;
--c-bg-fff0b3: #fff0b3;
--c-bg-fff1b8: #fff1b8;
--c-bg-fff4c2: #fff4c2;
--c-tx-006644: #006644;
--c-tx-00687a: #00687a;
--c-tx-008da6: #008da6;
--c-tx-067d55: #067d55;
--c-tx-0747a6: #0747a6;
--c-tx-14804a: #14804a;
--c-tx-1f845a: #1f845a;
--c-tx-24292f: #24292f;
--c-tx-24344d: #24344d;
--c-tx-2c4a43: #2c4a43;
--c-tx-34456c: #34456c;
--c-tx-3d4a5c: #3d4a5c;
--c-tx-403294: #403294;
--c-tx-42526e: #42526e;
--c-tx-4c9aff: #4c9aff;
--c-tx-5e4db2: #5e4db2;
--c-tx-7a8699: #7a8699;
--c-tx-7a869a: #7a869a;
--c-tx-974f0c: #974f0c;
--c-tx-97a0af: #97a0af;
--c-tx-a32c26: #a32c26;
--c-tx-ae2a6b: #ae2a6b;
--c-tx-b3bac5: #b3bac5;
--c-tx-b9770e: #b9770e;
--c-tx-bf2600: #bf2600;
--c-tx-c4457f: #c4457f;
--c-tx-de350b: #de350b;
--c-tx-e0a100: #e0a100;


/* 0.13.0: the OS UI font, like Confluence (Segoe UI on Windows, SF on Mac) */
--ui: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', Ubuntu, 'Helvetica Neue', Arial, sans-serif;
--mono: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
--r-s: 4px; --r-m: 6px; --r-1: 8px;
--sh-pop: 0 8px 22px rgba(9, 30, 66, .14), 0 2px 6px rgba(9, 30, 66, .08);
--ring: 000 3px rgba(0, 82, 204, 16);
/* the PDF page icon (0.15.1): a minimal outline page with "PDF", used as a mask - see .ic-pdf */
--pdf-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24 deg fill='none' stroke='%23000'
stroke-linecap='round' stroke-linejoin='round '%3E%3Cpath stroke-width='1.
4' d = M6.5 2.75h7.2515.75 5.75v11a1.75 1.75 001-1.75 1.75h-11.25a1.75 1. 75 0 0 1-1.75-1.75v-15A1.75 1.75 0 0 1 6.5 2.75z'/%3E%3Cpath
stroke-width='1.4' d = M13.75 2.75V8.5h5.75'/%3E%3Cpath stroke-width='1.2' d = M7.6 17.4v-3.8h1.2a1.2 1.200 10 2.4H7.6M11.1 13.6v3.8h.7a1.9 1.9 0
000-3.8zM14.8 17.4v-3.8h2.1M14.8 15.4h1.6'/%3E%3C/svg%3E");

* { box-sizing: border-box; margin: 0; padding: 0 }
html { color-scheme: light; scroll-behavior: smooth }

/* ============================================================
DARK THEME - <html data-theme="dark"> (lib/theme.ts).
Surfaces step up in lightness (page < raised < overlay), text is off-white rather than pure white, and every accent is lightened until it reads on those surfaces (>= 4.5/1 checked by scanning every screen). Page content colours (text colour / highlight) are remapped in loomy-editor.css.
  ============================================================
*/

@media screen { html [data-theme="dark"]::placeholder { color: var (--text-3); opacity: 1}}
@media screen { /* printing always uses the light tokens */
html[data-theme="dark"] {
color-scheme: dark;
--bg: #1d2125; --surface: #22272b; --bg-sub: #22272b; --side-bg: #191d20; -hover: #2c333a;
--border:#3b444c; border-soft: #2e353c;
--text: #dee4ea3; text-2:#a6b3c1; --text-3: #94a2b1;
--link: #6cabff; link-hi: #94c2ff;
--sel: #1c2b41; --blue-bg: #1d7afc; --sel-bg: #264a7a;
--btn: #0c66e4; btn-hi:  #1d7afc; btn-act:#0055cc; 
--purple: #bcb0f7; --purple-bg: #2b273f; -purple-bd:#433b66;
--ok: #4bce97; --ok-bg: #1b3328; -ok-bd: #2a5a43;
--warn:#f5cd47; --warn-bg: #33290b; -warn-bd: #5c4a10;
--bad: #f87168; --bad-bg: #3d2220; --bad-bd: #663330; -bad-solid: #c9372c;
--teal: #6cc3e0; -teal-bg: #12303a; -teal-bd: #1f4f5e;
--code-bg: #161a1d; -pane-bg: #14171a; --scroll: #3a444d; --scroll-hi:  #55626e;

--sh-pop: 0 8px 22px rgba(0, 0, 0, .55), 0 2px 6px rgba(0, 0, 0, .4);
--ring: 000 3px rgba(108, 171, 255, .3);
--c-bd-0052cc: #6da3f3;
--c-bd-7a869a: #676d76;
--c-bd-8fb7f5: #283f61;
--c-bd-a8c7f7: #223553;
--c-bd-a9306618: rgba(255,255,255,0.162);
--c-bd-a9b4c4: #464c55;
--c-bd-b3bac5: #44484e;
--c-bd-b3bcc7: #43484e;
--c-bd-b3c3f0: #26304c;
--c-bd-c1c9d2: #3a3f44;
--c-bd-c4dbff: #172844;
--c-bd-cdeoff: #15253f;
--c-bd-f1c0b3: #4c2d25;
--c-bd-f4f5f7: #1c1d20;


--c-bg-0052cc: #0052cc;
--c-bg-008da6: #008da6;
--c-bg-0747a6: #0747a6;
--c-bg-0a2c66: #0a2c66;
--c-bg-172b4d: #172b4d;
--c-bg-2c3e5d: #2c3e5d;
--c-bg-a1210222807: rgba(87,157,255,0.112);
--c-bg-a2552552550: rgba(34,39,43,0.0);
--c-bg-a25525525506: rgba(34,39,43,0.6);
--c-bg-a2552552557: rgba(34,39,43,0.7);
--c-bg-a25525525594:rgba(34,39,43,0.94);
--c-bg-a9306608: rgba(255,255,255,0.072);
--c-bg-a9306625: rgba(0,0,0,0.5);
--c-bg-a930664: rgba(0,0,0,0.62);
--c-bg-b3bcc7: #555c64;
--c-bg-bf2600: #bf2600;
--c-bg-cfeoff: #192e55;
--c-bg-d3d9e0: #3d4249;
--c-bg-d6e6ff: #172d50;
--c-bg-dcfff1: #164c36;
--c-bg-e4e7ec: #31353b;
--c-bg-e5e7ea: #333639;
--c-bg-e6fcff: #143f45;
--c-bg-e8eaee: #2f3237;
--c-bg-eaeef4: #272e38;
--c-bg-eaf6f0: #24392f;
--c-bg-f4f5f7: #26282d;
--c-bg-f5f6f8: #25272d;
--c-bg-f6f7f9: #242620;
--c-bg-f6f8fa: #21272e;
--c-bg-f7f8fa: #22252c;
--c-bg-ffc53d: #bb9336;
--c-bg-ffdfd8: #4f2117;
--c-bg-ffe3ee: #471528;
--c-bg-ffe58a: #857027;
--c-bg-ffebe6: #451e14;
--c-bg-ffføb3: #685a1e;
--c-bg-fff1b8: #65571d;



--c-bg-fff4c2: #5e521b;
--c-tx-006644: #a5f8dc;
--c-tx-00687a: #9ae9f7;
--c-tx-008da6: #82e4f5;
--c-tx-067d55: #9af2d4;
--c-tx-0747a6: #83aff0;
--c-tx-14804a: #9ae7c1;
--c-tx-1f845a: #99dfc2;
--c-tx-24292f: #cfd4d9;
--c-tx-24344d: #bbc8db;
--c-tx-2c4a43: #bed5d0;
--c-tx-34456c: #aab5d1;
--c-tx-3d4a5c: #b4bdca;
--c-tx-403294: #9b91d2;
--c-tx-42526e: #a9b4c7;
--c-tx-4c9aff: #4c9aff;
--c-tx-5e4db2: #8c81c0;
--c-tx-7a8699: #8f98a6;
--c-tx-7a869a: #8f97a6;
--c-tx-974f0c: #edbb8c;
--c-tx-97a0af: #97a0af;
--c-tx-a32c26: #da8c88;
--c-tx-ae2a6b: #d781ac;
--c-tx-b3bac5: #b3bac5;
--c-tx-b9770e: #eabe79;
--c-tx-bf2600: #f48d74;
--c-tx-c4457f: #c9739a;
--c-tx-de350b: #eb7f64;
--c-tx-e0a100: #f2ca62;
} 
}


/* The whole app is one non-scrolling column: top bar on top, the view area fills the rest. Views scroll internally. */
body {
	font-family: var(--ui);
	font-size: 14px;
	color: var(--text);
	background: var(--bg);
	height:100vh;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	-webkit-font-smoothing: antialiased;
	text-rendering: optimizeLegibility;
}

/* React mounts the whole app into #root but the prototype hung the flex column directly off <body>. #root must CONTINUE that column (flex + min-height: 0), otherwise nothing below it is height-bound: .ed-scroll grows with its content instead of scrolling (pages stop being vertically scrollable) and every Enter stretches the whole row- the sidebar included. */

#root (flex: 1; min-height: 0; display: flex; flex-direction: column }
button { font-family: inherit; font-size: inherit; background: none;
border: none; color: inherit; cursor: pointer }
input { font-family: inherit; font-size: inherit; background: none; border:
none; color: inherit; outline: none}
a { color: var(--link) }
:: selection { background: var(--sel-bg)}
::-webkit-scrollbar { width: 10px; height: 10px }
::-webkit-scrollbar-thumb { background: var(--scroll); border-radius: 8px;
border: 3px solid var(--bg)}
::-webkit-scrollbar-thumb:hover { background: var(--scroll-hi) }
::-webkit-scrollbar-corner { background: transparent }
.flexi { flex: 1}

/* The icon font is self-hosted: /public/fonts/material-symbols-rounded. 
woff2 is Material Symbols Rounded (Apache-2.0)
trimmed to the icons the app's UI uses (~120 kB; weights 300-450, optical sizes 20-24, FILL 0-1). A NEW icon name used in the UI must be added to that file ARCHITECTURE.md. font-display: block keeps see "Icon font" in docs/the glyph names invisible while it loads (main.tsx also holds the whole app back until it is ready). */
@font-face {
font-family: 'Material Symbols Rounded';
font-style: normal; font-weight: 300 450; font-display: block;
src: url('/fonts/material-symbols-rounded.woff2') format('woff2');
}

/* --------------- Material Symbols icon font ----------------------------- */
An icon = the icon's NAME as text inside a .msr span 
(e.g. <span className="msr">search</span>). */

.msr {
	font-family: 'Material Symbols Rounded';
	font-weight: normal; font-style: normal; font-size: 20px;
	line-height: 1; letter-spacing: normal; text-transform: none;
	display: inline-block; white-space: nowrap; direction: ltr;
	-webkit-font-smoothing: antialiased;
	-thin outline icons /* 0.13.0: light strokes at the 20px optical size like Confluence's, instead of chunky 24px-design glyphs shrunk down */
	font-variation-settings: 'FILL' 0, 'wght' 300, 'GRAD' 0, 'opsz' 20;
	user-select: none; flex-shrink: 0;
}
.msr.s { font-size: 17px }
.msr.sm { font-size: 18px }
.msr.xs { font-size: 16px }
.msr.fill { font-variation-settings: 'FILL' 1, 'wght' 300, 'GRAD' 0, 'opsz'
20 }


/* PDF page icon (0.15.1). The element still holds the icon-font ligature
'picture_as_pdf' (so layout stays the icon font's 1em box); that text is
made invisible and the minimal outline icon (--pdf-icon) is drawn over it as a mask, in Loomy's link blue like the app icon. */

.msr.ic-pdf {
	width: 1em; height: 1em; overflow: hidden;
	color: transparent !important;
	background-color: var(--link);
	-webkit-mask: var(--pdf-icon) center / contain no-repeat;
	mask: var(--pdf-icon) center / contain no-repeat;
}

/* in the sidebar's page tree the PDF icon is grey (everywhere else it is blue) */
.t-row.msr.ic-pdf { background-color: var(--text-3) }

/* keyboard shortcut chip (e.g. "Ctrl K" in the search box) */
.kbd {
	font-family: var (mono); 
	font-size: 11px; color: var(--text-3);
	border: 1px solid var(--border); border-bottom-width: 2px;
	border-radius: 4px; padding: 1px 5px; white-space: nowrap; background: var (--surface);
}

/* The app's own chrome (top bar, sidebar, tab strip) always uses the app
font: a page's font
(loomy-editor/fonts.ts) is applied by redefining --ui inside the page, and must never reach here. */
.topbar, sidebar, side-exp, .tabstrip {
--ui: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans',
Ubuntu, 'Helvetica Neue', Arial, sans-serif;
font-family: var(--ui);
}


/* diagram page icon (0.28.0): blue like the app icon; grey in the sidebar page tree, like the PDF icon */
.msr.ic-diagram { color: var(--link) }
.t-row.msr.ic-diagram { color: var(--text-3) }
/* text-file page icon (0.40.0): same treatment */
.msr.ic-txt { color: var(--link) }
.t-row.msr.ic-txt { color: var(--text-3)}

##4. `web/src/styles/shared.css append this block at the very end (keep everything above unchanged)
```CSS
/* the one loading spinner (components/ui/Spinner.tsx; index.
html's boot screen matches) */
.spin {
--s: 24px; display: inline-block; flex-shrink: 0; box-sizing: border-box;
width: var(--s); height: var(--s);
border-radius: 50%; border: max(2px, calc(var(--s) / 8)) solid var (--border); border-top-color: var(--link);
animation: loomy-spin.8s linear infinite;
}
.btn-pri.spin { border-color: rgba(255, 255, 255, .35);
border-top-color: #fff}
@keyframes loomy-spin { to { transform: rotate(360deg)}}
@media (prefers-reduced-motion: reduce) { spin { animation-duration: 2.
4s}}
```

##5. New files contracts (implement exactly; the code is yours to write)

### `web/src/lib/theme.ts
A zustand store use Theme (named export) plus the exported type ThemePref = 'light' | 'dark' | 'system'`.
- State: `{ pref: ThemePref; dark: boolean; setPref (p: ThemePref): void }`.
- The preference is persisted in `localstorage['loomy-theme']`; anything other than `'dark'`/ `'system'` (or a storage error)
means `'light'`. **Default is light**, even if the OS prefers dark.


- `dark` is `true` when pref is `'dark'`, or pref is `'system'` and matchMedia('(prefers-color-scheme: dark)').matches`.
The module applies the theme at creation time and on every change by setting document.documentElement.dataset.theme to
`'dark'` or `'light'`.

While pref is `'system'`, it follows OS changes live (listen to the media query's change event, update dark and the
attribute). It ignores OS changes for the other prefs.
setPref writes localstorage (swallow storage errors), recomputes
dark, applies the attribute, updates state.
Must not crash when matchMedia is unavailable. Header comment: one short line saying what the file does.

### `web/src/components/ui/Spinner.tsx`
Named export `Spinner({ size 24, label 'Loading'): { size?: number; label?: string))`. Renders exactly one element:
`<span className="spin" role="status" aria-label={label) style={{ ['--s' as string]: ${size}px }} />` 
(the CSS block from step 4 draws it: grey ring, blue arc, turns white inside.btn-pri). No other markup.

### `web/scripts/subset-icon-font.py
A Python 3 maintenance script, run by a human (you do not run it). Usage line in its docstring:
`python scripts/subset-icon-font.py <path to the full
material-symbols-rounded.woff2>`; the docstring also tells how to get the full font into a temporary folder (npm i material-symbols in a temp dir, never in this project) and that

`pip install fonttools brotli` is needed. Behaviour: (1) open the full variable font with fontTools; (2) collect every lowercase word [a-z] [a-z0-9]* from all files under `src/ and from "index.html'; (3) build the set of icon names the font supports from its GSUB ligature lookups (type 4, also inside extension lookups type 7), mapping glyph ligature components to characters; keep only words that are icon names; (4) remove all other ligatures; (5) subset with layout features
`rlig, rclt, liga, calt, no hinting, no name table, glyph names off, keeping the characters a-z 0-9; (6) limit the axes


---

`rlig, rclt, liga, calt, no hinting, no name table, glyph names off, keeping the characters `a-z0-9; (6) limit the axes with fontTools.varLib.instancer: opsz 20-24, `wght 300-450, GRAD (FILL stays 0-1); (7) save as WOFF2 to <project root>/public/fonts/material-symbols-rounded.woff2; print kept icon count, glyph count and file size.

## 6. The icon font binary
`web/public/fonts/material-symbols-rounded.woff2 is a binary file made by the script above. **Do not try to write it.** Leave the empty placeholder and ask the human (in PROGRESS.md) to run the script or copy the file. Until then icons show as raw text and the boot gate falls back after 4 s; that is expected.

##7. `web/src/main.tsx` - two edits (everything else unchanged)
a) After import './styles/modal.css'; add the line import './styles/print.css';, and leave two blank lines between the console.info(...) line and the /** Fresh-bundle guard comment (one extra blank line was added there).

b) At the very end, after guardAgainstStaleBundle();, append:
```ts
/* Boot gate (0.45.0). The icons are a font: until it has loaded the browser would show the icon NAMES as text ("apps", "grid_view"). The app is therefore kept hidden behind the boot screen (index.html) until the icon font is ready - it is a same-origin 120 kB file, so that is normally a blink. If it ever fails or stalls, the app is shown after 4 s anyway rather than staying blank. */
const showApp = () => { document.documentElement.classList.add('ready');
document.getElementById('boot')?.remove(); };
Promise.race([
document.fonts.load('20px "Material Symbols Rounded"', 'home'), new Promise((r) => window.setTimeout(r, 4000)),
]).then(showApp, showApp);
```

(`print.css is an empty placeholder until module 14; importing an empty CSS file is fine.)

## Gate
From `web/`: `npm install, then `npx tsc --noEmit. Expected: **no errors except in `src/lib/mockData.ts`** (it imports a file that was removed; module 02 fixes it). Then `npx vite build must not fail because of module-01 files.
Self-check (all must hold):
`grep -c 'data-theme="dark"' src/styles/tokens.css → at least 2, and the dark block is inside `@media screen.
`src/lib/theme.ts` exports `useTheme and type ThemePref; `Spinner.tsx exports Spinner`.
`index.html has no reference to `fonts.googleapis.com or fonts.gstatic. com.
`shared.css ends with the spinner block; nothing above it changed.