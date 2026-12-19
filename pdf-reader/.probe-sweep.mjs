import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const DPR = Number(process.env.PROBE_DPR || 1.5);
const SIDEBAR_LEFT = Number(process.env.PROBE_LEFT || 199.5);
const SCROLL_TOP = Number(process.env.PROBE_TOP || 56.5);
const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
const page = await context.newPage();
const W = 992, H = 1403;
const CSSW = W / DPR, CSSH = H / DPR;
const scrollerW = 1516 - SIDEBAR_LEFT;
const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: ${SIDEBAR_LEFT}px; top: ${SCROLL_TOP}px; width: ${scrollerW}px; height: 641px; overflow: auto; background: #00c000; }
.centerer { display: flex; align-items: center; justify-content: center; width: max-content; min-width: 100%; height: max-content; min-height: 100%; padding: 1px 32px 28px; }
.sheet { position: relative; flex: none; overflow: hidden; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; }
.inner { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas { position: absolute; left: 0; top: 0; display: block; width: ${CSSW}px; height: ${CSSH}px; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="centerer"><div class="sheet"><div class="inner"><canvas id="cv" width="${W}" height="${H}"></canvas></div></div></div></div>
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
window.__info = () => {
  cv.style.transform = 'none';
  const sc = document.getElementById('scroller');
  const scRect = sc.getBoundingClientRect();
  const r = cv.getBoundingClientRect();
  const ox = scRect.left + sc.clientLeft, oy = scRect.top + sc.clientTop;
  return { r: { left: r.left, top: r.top, w: r.width, h: r.height }, local: { left: r.left - ox + sc.scrollLeft, top: r.top - oy + sc.scrollTop }, origin: { x: ox, y: oy }, dpr: devicePixelRatio };
};
window.__set = (tx, ty, sx, sy) => { cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')'; };
</script></body></html>`;
await page.setContent(html);
await page.waitForTimeout(200);
const info = await page.evaluate(() => window.__info());
console.log('DPR', DPR, 'left', SIDEBAR_LEFT, 'top', SCROLL_TOP, 'info', JSON.stringify(info));

const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
const analyzer = await analyzerContext.newPage();
await analyzer.setContent('<!doctype html><html><body></body></html>');

async function measure() {
  await page.waitForTimeout(35);
  const buf = await page.screenshot();
  const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
  return analyzer.evaluate(async ({ dataUrl }) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const px = (x, y) => { const o = (y * cv.width + x) * 4; return [data[o], data[o+1], data[o+2]]; };
    const isCanvas = (x, y) => { const [r, g, b] = px(x, y); return g < 10 && (r > 3 || b > 3); };
    // pick a row near the vertical middle of the canvas: find first row with >500 canvas pixels
    let rowY = -1;
    for (let y = 0; y < cv.height; y++) {
      let c = 0; for (let x = 0; x < cv.width; x += 4) if (isCanvas(x, y)) c++;
      if (c > 100) { rowY = y; break; }
    }
    if (rowY < 0) return { err: 'no canvas' };
    // scan at rowY + 20 (inside)
    const y = Math.min(cv.height - 1, rowY + 20);
    const Rs = [];
    let first = -1, last = -1;
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(px(x, y)[0]); }
    // vertical column: choose x inside canvas
    const xv = first + 50;
    const Bs = [];
    let vf = -1, vl = -1;
    for (let yy = 0; yy < cv.height; yy++) if (isCanvas(xv, yy)) { if (vf < 0) vf = yy; vl = yy; Bs.push(px(xv, yy)[2]); }
    function bad(vals) { let n = 0; for (const v of vals) if (Math.min(Math.abs(v), Math.abs(v - 255)) > 2) n++; return { bad: n, len: vals.length, head: vals.slice(0, 6), first, last, vf, vl }; }
    return { h: bad(Rs), v: bad(Bs) };
  }, { dataUrl });
}

const dpr = DPR;
const L = Math.round(info.local.left), T = Math.round(info.local.top);
const exactSx = W / (info.r.w * dpr), exactSy = H / (info.r.h * dpr);
const roundSx = W / (Math.round(info.r.w) * dpr), roundSy = H / (Math.round(info.r.h) * dpr);
console.log('r', JSON.stringify(info.r), 'L', L, 'T', T, 'exactS', exactSx.toFixed(6), exactSy.toFixed(6), 'roundS', roundSx.toFixed(6), roundSy.toFixed(6));

async function sweep(label, sx, sy, baseTx, baseTy, from, to, step) {
  const results = [];
  for (let d = from; d <= to + 1e-9; d += step) {
    const tx = baseTx + d, ty = baseTy + d;
    await page.evaluate(([tx, ty, sx, sy]) => window.__set(tx, ty, sx, sy), [tx, ty, sx, sy]);
    const r = await measure();
    results.push({ d: +d.toFixed(4), tx: +tx.toFixed(4), hBad: r.h?.bad ?? -1, vBad: r.v?.bad ?? -1, hLen: r.h?.len, vLen: r.v?.len, hHead: r.h?.head });
  }
  const crisp = results.filter((r) => r.hBad === 0 && r.vBad === 0);
  console.log(`--- ${label} sx=${sx.toFixed(6)} sy=${sy.toFixed(6)} base=(${baseTx.toFixed(4)},${baseTy.toFixed(4)}) step=${step} ---`);
  console.log('crisp deltas:', crisp.map((r) => `${r.d}(tx=${r.tx},ty=${r.ty})`).join(' ') || 'NONE');
  const best = [...results].sort((a, b) => (a.hBad + a.vBad) - (b.hBad + b.vBad)).slice(0, 3);
  console.log('best:', JSON.stringify(best));
}

async function sweepAxis(label, sx, sy, baseTx, baseTy, from, to, step) {
  const hRes = [], vRes = [];
  for (let d = from; d <= to + 1e-9; d += step) {
    await page.evaluate(([tx, ty, sx, sy]) => window.__set(tx, ty, sx, sy), [baseTx + d, baseTy, sx, sy]);
    let r = await measure();
    hRes.push({ d: +d.toFixed(4), tx: +(baseTx + d).toFixed(4), bad: r.h?.bad ?? -1, len: r.h?.len, head: r.h?.head });
    await page.evaluate(([tx, ty, sx, sy]) => window.__set(tx, ty, sx, sy), [baseTx, baseTy + d, sx, sy]);
    r = await measure();
    vRes.push({ d: +d.toFixed(4), ty: +(baseTy + d).toFixed(4), bad: r.v?.bad ?? -1, len: r.v?.len, head: r.v?.head });
  }
  console.log(`--- ${label} sx=${sx.toFixed(6)} sy=${sy.toFixed(6)} baseTx=${baseTx.toFixed(4)} baseTy=${baseTy.toFixed(4)} ---`);
  console.log('H crisp d:', hRes.filter((r) => r.bad === 0).map((r) => r.d + '->tx' + r.tx).join(' ') || 'NONE');
  console.log('V crisp d:', vRes.filter((r) => r.bad === 0).map((r) => r.d + '->ty' + r.ty).join(' ') || 'NONE');
  const bh = [...hRes].sort((a, b) => a.bad - b.bad).slice(0, 4);
  const bv = [...vRes].sort((a, b) => a.bad - b.bad).slice(0, 4);
  console.log('H best:', JSON.stringify(bh));
  console.log('V best:', JSON.stringify(bv));
}

const baseTx = (Math.round(L * dpr) - L * dpr) / dpr;
const baseTy = (Math.round(T * dpr) - T * dpr) / dpr;
await sweepAxis('roundScale axis', roundSx, roundSy, baseTx, baseTy, -1, 1, 0.05);
if (Math.abs(roundSx - 1) > 1e-6 || Math.abs(roundSy - 1) > 1e-6) {
  await sweepAxis('unitScale axis', 1, 1, baseTx, baseTy, -1, 1, 0.05);
}
await browser.close();
