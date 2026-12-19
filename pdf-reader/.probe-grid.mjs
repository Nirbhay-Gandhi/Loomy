import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const DPRS = (process.env.PROBE_DPRS || '1,1.25,1.5,1.75,2,1.33,3').split(',').map(Number);
const POSITIONS = [
  [0, 57],
  [197.8, 56.5],
  [198.390625, 57],
  [199.5, 57.4],
  [200.9, 56.1],
];
const SCROLLS = [0, 1, 2, 5, 19, 41, 100];

let total = 0;
let failures = 0;

for (const DPR of DPRS) {
  const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
  const page = await context.newPage();
  const W = 992, H = 1403;
  const CSSW = W / DPR, CSSH = H / DPR;
  const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: 0px; top: 57px; width: 1516px; height: 641px; overflow: auto; background: #00c000; }
.centerer { display: flex; align-items: center; justify-content: center; width: max-content; min-width: 100%; height: max-content; min-height: 100%; padding: 1px 32px 28px; }
.row { display: flex; align-items: center; justify-content: center; flex: none; will-change: transform, opacity; }
.stage { display: flex; align-items: center; justify-content: center; flex: none; gap: 14px; }
.page { display: flex; align-items: center; justify-content: center; flex: none; }
.sheet { position: relative; flex: none; overflow: hidden; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; }
.inner { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas { position: absolute; left: 0; top: 0; display: block; width: ${CSSW}px; height: ${CSSH}px; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="centerer"><div class="row"><div class="stage"><div class="page"><div class="sheet"><div class="inner"><canvas id="cv" width="${W}" height="${H}"></canvas></div></div></div></div></div><div style="height:900px;flex:none"></div></div></div>
<script>
const W = ${W}, H = ${H};
const cv = document.getElementById('cv');
const sc = document.getElementById('scroller');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 0; img.data[o+1] = 0; img.data[o+2] = (y % 2) === 0 ? 255 : 0; img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);
window.__info = () => {
  cv.style.transform = 'none';
  const scRect = sc.getBoundingClientRect();
  const r = cv.getBoundingClientRect();
  const ox = scRect.left + sc.clientLeft, oy = scRect.top + sc.clientTop;
  return { rw: r.width, rh: r.height, localLeft: r.left - ox + sc.scrollLeft, localTop: r.top - oy + sc.scrollTop, vw: innerWidth, vh: innerHeight };
};
window.__snap = (physW, physH, scaleMode) => {
  const dpr = window.devicePixelRatio;
  cv.style.transform = 'none';
  const r = cv.getBoundingClientRect();
  // Chrome paints untransformed boxes snapped to whole CSS pixels in the
  // viewport; align that snapped top-left to the device pixel grid with a
  // sub-CSS-pixel transform, then scale the bitmap to the exact physical size.
  const Vx = Math.round(r.left), Vy = Math.round(r.top);
  const tx = (Math.round(Vx * dpr) - Vx * dpr) / dpr;
  const ty = (Math.round(Vy * dpr) - Vy * dpr) / dpr;
  const Wc = scaleMode === 'round' ? Math.max(1, Math.round(r.width)) : r.width;
  const Hc = scaleMode === 'round' ? Math.max(1, Math.round(r.height)) : r.height;
  const sx = physW / (Wc * dpr), sy = physH / (Hc * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { r, Vx, Vy, tx, ty, sx, sy };
};
window.__setScroller = (left, top, scroll) => { sc.style.left = left + 'px'; sc.style.top = top + 'px'; sc.style.width = (innerWidth - left) + 'px'; sc.scrollTop = scroll; };
</script></body></html>`;
  await page.setContent(html);
  await page.waitForTimeout(200);
  const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
  const analyzer = await analyzerContext.newPage();
  await analyzer.setContent('<!doctype html><html><body></body></html>');
  const Wphys = Math.round(W), Hphys = Math.round(H);

  async function measure() {
    await page.waitForTimeout(40);
    const buf = await page.screenshot();
    const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
    return analyzer.evaluate(async ({ dataUrl }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const px = (x, y) => { const o = (y * cv.width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
      const isCanvas = (x, y) => { const [r, g, b] = px(x, y); return g < 40 && (r > 3 || b > 3); };
      // pick row near top of canvas by scanning center column
      const cx = Math.floor(cv.width / 2);
      let top = -1;
      for (let y = 0; y < cv.height; y++) if (isCanvas(cx, y)) { top = y; break; }
      if (top < 0) return { error: 'no canvas' };
      const y = Math.min(cv.height - 3, top + 25);
      let first = -1, last = -1;
      const Rs = [];
      for (let x = 0; x < cv.width; x++) {
        const [r, g, b] = px(x, y);
        if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(r); }
      }
      const xv = Math.floor((first + last) / 2);
      let vf = -1, vl = -1;
      const Bs = [];
      for (let yy = 0; yy < cv.height; yy++) {
        const [r, g, b] = px(xv, yy);
        if (isCanvas(xv, yy)) { if (vf < 0) vf = yy; vl = yy; Bs.push(b); }
      }
      function bad(vals) {
        let n = 0, maxDev = 0;
        for (const v of vals) { const d = Math.min(Math.abs(v), Math.abs(v - 255)); if (d > maxDev) maxDev = d; if (d > 2) n++; }
        return { bad: n, len: vals.length, maxDev };
      }
      const h = bad(Rs), v = bad(Bs);
      return { h, v, first, last, vf, vl };
    }, { dataUrl });
  }

  for (const [left, top] of POSITIONS) {
    const scrolls = left === 198.390625 && [1, 1.25, 1.5, 2].includes(DPR) ? SCROLLS : [0];
    for (const st of scrolls) {
      await page.evaluate(([l, t, s]) => window.__setScroller(l, t, s), [left, top, st]);
      await page.waitForTimeout(30);
      const info = await page.evaluate(() => window.__info());
      const snap = await page.evaluate(([w, h, mode]) => window.__snap(w, h, mode), [Wphys, Hphys, process.env.PROBE_SCALE || 'exact']);
      const m = await measure();
      total++;
      const hOk = m.h && m.h.bad === 0;
      const vOk = m.v && m.v.bad === 0;
      if (!hOk || !vOk) failures++;
      const flag = hOk && vOk ? 'OK  ' : 'FAIL';
      console.log(`DPR ${DPR} pos ${left},${top} scroll ${st} ${flag} hBad=${m.h?.bad}/${m.h?.len} vBad=${m.v?.bad}/${m.v?.len} r=${info.localLeft.toFixed(3)},${info.localTop.toFixed(3)} V=${snap.Vx},${snap.Vy} tx=${snap.tx.toFixed(4)} ty=${snap.ty.toFixed(4)} sx=${snap.sx.toFixed(6)} first=${m.first} vf=${m.vf}`);
    }
  }
  await analyzerContext.close();
  await context.close();
}
console.log(`TOTAL ${total} FAILURES ${failures}`);
await browser.close();
