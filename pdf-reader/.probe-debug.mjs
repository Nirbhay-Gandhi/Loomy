import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const DPR = Number(process.env.PROBE_DPR || 1.25);
const LEFT = Number(process.env.PROBE_LEFT || 0);
const TOP = Number(process.env.PROBE_TOP || 57);
const LOCX = Number(process.env.PROBE_LOCX || 361.203125);
const LOCY = Number(process.env.PROBE_LOCY || 1);
const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
const page = await context.newPage();
const W = 992, H = 1403, CSSW = W / DPR, CSSH = H / DPR;
const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: ${LEFT}px; top: ${TOP}px; width: ${1516 - LEFT}px; height: 641px; overflow: auto; background: #00c000; }
.content { position: relative; width: 4000px; height: 1500px; background: #00c000; }
.sheet { position: absolute; left: ${LOCX}px; top: ${LOCY}px; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; overflow: hidden; }
.inner { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas { position: absolute; left: 0; top: 0; display: block; width: ${CSSW}px; height: ${CSSH}px; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="content"><div id="sheet" class="sheet"><div class="inner"><canvas id="cv" width="${W}" height="${H}"></canvas></div></div></div></div>
<script>
const W = ${W}, H = ${H};
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 0; img.data[o+1] = 0; img.data[o+2] = (y % 2) === 0 ? 255 : 0; img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);
window.__raw = () => {
  cv.style.transform = 'none';
  const r = cv.getBoundingClientRect();
  return { left: r.left, top: r.top, w: r.width, h: r.height };
};
window.__apply = (tx, ty, sx, sy) => {
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  const r = cv.getBoundingClientRect();
  return { left: r.left, top: r.top, w: r.width, h: r.height };
};
</script></body></html>`;
await page.setContent(html);
await page.waitForTimeout(200);
const base = await page.evaluate(() => window.__raw());
console.log('DPR', DPR, 'base', JSON.stringify(base), 'phys', (base.left * DPR).toFixed(3), (base.top * DPR).toFixed(3));
const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
const analyzer = await analyzerContext.newPage();
await analyzer.setContent('<!doctype html><html><body></body></html>');
async function measure() {
  await page.waitForTimeout(60);
  const buf = await page.screenshot();
  const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
  return analyzer.evaluate(async ({ dataUrl }) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const px = (x, y) => { const o = (y * cv.width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
    const isCanvas = (x, y) => { const [r, g, b] = px(x, y); return g < 60 && (r > 3 || b > 3); };
    const cx = Math.floor(cv.width / 2);
    let top = -1;
    for (let y = 0; y < cv.height; y++) if (isCanvas(cx, y)) { top = y; break; }
    if (top < 0) return { err: 'none' };
    const y = top + 20;
    const Rs = [];
    let first = -1, last = -1;
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(px(x, y)[0]); }
    const xv = Math.floor((first + last) / 2);
    let vf = -1, vl = -1; const Bs = [];
    for (let yy = 0; yy < cv.height; yy++) if (isCanvas(xv, yy)) { if (vf < 0) vf = yy; vl = yy; Bs.push(px(xv, yy)[2]); }
    function bad(vals) { let n = 0, maxDev = 0; for (const v of vals) { const d = Math.min(Math.abs(v), Math.abs(255 - v)); if (d > maxDev) maxDev = d; if (d > 2) n++; } return { bad: n, len: vals.length, maxDev }; }
    return { h: { ...bad(Rs), first, last }, v: { ...bad(Bs), first: vf, last: vl }, hHead: Rs.slice(0, 8) };
  }, { dataUrl });
}
const Vx = Math.round(base.left), Vy = Math.round(base.top);
const tx = (Math.round(Vx * DPR) - Vx * DPR) / DPR;
const ty = (Math.round(Vy * DPR) - Vy * DPR) / DPR;
const wr = Math.max(1, Math.round(base.w)), hr = Math.max(1, Math.round(base.h));
const localLeft = base.left - LEFT; // scroller at scroll 0, border 0
const localTop = base.top - TOP;
const Lx = Math.round(localLeft), Ly = Math.round(localTop);
const ltx = (Math.round(Lx * DPR) - Lx * DPR) / DPR;
const lty = (Math.round(Ly * DPR) - Ly * DPR) / DPR;
const variants = [
  ['exact tx/ty', tx, ty, W / (base.w * DPR), H / (base.h * DPR)],
  ['round tx/ty', tx, ty, W / (wr * DPR), H / (hr * DPR)],
  ['local exact', ltx, lty, W / (base.w * DPR), H / (base.h * DPR)],
  ['local round', ltx, lty, W / (wr * DPR), H / (hr * DPR)],
  ['local tx, view ty, round', ltx, ty, W / (wr * DPR), H / (hr * DPR)],
  ['view tx, local ty, round', tx, lty, W / (wr * DPR), H / (hr * DPR)],
  ['zero-round', 0, 0, W / (wr * DPR), H / (hr * DPR)],
];
for (const [label, ttx, tty, sx, sy] of variants) {
  const rect = await page.evaluate(([a, b, c, d]) => window.__apply(a, b, c, d), [ttx, tty, sx, sy]);
  const m = await measure();
  console.log(`${label}: l=${localLeft.toFixed(3)},${localTop.toFixed(3)} lRound=${Lx},${Ly} V=${Vx},${Vy} t=${ttx.toFixed(4)},${tty.toFixed(4)} s=${sx.toFixed(6)},${sy.toFixed(6)} | hBad=${m.h.bad}/${m.h.len} first=${m.h.first} | vBad=${m.v.bad}/${m.v.len} vf=${m.v.first}`);
}
await browser.close();
