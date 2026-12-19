import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const DPRS = (process.env.PROBE_DPRS || '1.25,1.5,1.75,2,1').split(',').map(Number);
const POSITIONS = [
  [0, 57],
  [197.8, 56.5],
  [198.390625, 57],
  [199.5, 57.4],
  [200.9, 56.1],
];
const SCROLLS = [0, 1, 2, 5, 19, 41, 100];
const CSSW = 793.65, CSSH = 1122.45;

let total = 0;
let failures = 0;

for (const DPR of DPRS) {
  const PW = Math.round(CSSW * DPR);
  const PH = Math.round(CSSH * DPR);
  const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
  const page = await context.newPage();
  const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: 0px; top: 57px; width: 1516px; height: 641px; overflow: auto; background: #00c000; }
.pages { display: flex; flex-direction: column; align-items: center; gap: 22px; width: max-content; min-width: 100%; padding: 1px 32px 28px; }
.page { flex: none; display: flex; justify-content: center; }
.sheet { position: relative; flex: none; overflow: hidden; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; }
.host { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
canvas { position: absolute; left: 0; top: 0; display: block; width: 100%; height: 100%; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="pages"><div class="page"><div class="sheet"><div id="host" class="host"><canvas id="cv" width="${PW}" height="${PH}"></canvas></div></div></div><div style="height:900px;width:1px;flex:none"></div></div></div>
<script>
const PW = ${PW}, PH = ${PH};
const cv = document.getElementById('cv');
const sc = document.getElementById('scroller');
const host = document.getElementById('host');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(PW, PH);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
  const o = (y * PW + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 20;
  img.data[o+1] = 0;
  img.data[o+2] = (y % 2) === 0 ? 255 : 20;
  img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);
window.__apply = () => {
  const dpr = window.devicePixelRatio;
  const scRect = sc.getBoundingClientRect();
  const hr = host.getBoundingClientRect();
  const localLeft = hr.left - (scRect.left + sc.clientLeft) + sc.scrollLeft;
  const localTop = hr.top - (scRect.top + sc.clientTop) + sc.scrollTop;
  const L = Math.floor(localLeft);
  const T = Math.floor(localTop);
  const tx = (Math.round(L * dpr) - L * dpr) / dpr;
  const ty = (Math.round(T * dpr) - T * dpr) / dpr;
  const Wc = Math.max(1, Math.round(hr.width));
  const Hc = Math.max(1, Math.round(hr.height));
  const sx = PW / (Wc * dpr);
  const sy = PH / (Hc * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { localLeft, localTop, L, T, tx, ty, sx, sy, Wc, Hc };
};
window.__setScroller = (left, top, scroll) => { sc.style.left = left + 'px'; sc.style.top = top + 'px'; sc.style.width = (innerWidth - left) + 'px'; sc.scrollTop = scroll; };
</script></body></html>`;
  await page.setContent(html);
  await page.waitForTimeout(200);
  const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
  const analyzer = await analyzerContext.newPage();
  await analyzer.setContent('<!doctype html><html><body></body></html>');

  async function measure() {
    await page.waitForTimeout(35);
    const buf = await page.screenshot();
    const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
    return analyzer.evaluate(async ({ dataUrl, PW, PH }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const px = (x, y) => { const o = (y * cv.width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
      const isCanvas = (x, y) => { const [r, g, b] = px(x, y); return g < 60 && (r > 12 || b > 12); };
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
        for (const v of vals) { const d = Math.min(Math.abs(v - 255), Math.abs(v - 20)); if (d > maxDev) maxDev = d; if (d > 2) n++; }
        return { bad: n, len: vals.length, maxDev };
      }
      return { h: bad(Rs), v: bad(Bs), first, last, vf, vl };
    }, { dataUrl, PW, PH });
  }

  for (const [left, top] of POSITIONS) {
    await page.evaluate(([l, t]) => window.__setScroller(l, t, 0), [left, top]);
    const setup = await page.evaluate(() => window.__apply());
    const scrolls = left === 198.390625 ? SCROLLS : [0];
    for (const st of scrolls) {
      await page.evaluate((s) => { document.getElementById('scroller').scrollTop = s; }, st);
      const snap = st === 0 ? setup : await page.evaluate(() => {
        const dpr = window.devicePixelRatio;
        const sc = document.getElementById('scroller'); const host = document.getElementById('host'); const cv = document.getElementById('cv');
        const scRect = sc.getBoundingClientRect(); const hr = host.getBoundingClientRect();
        const localLeft = hr.left - (scRect.left + sc.clientLeft) + sc.scrollLeft;
        const localTop = hr.top - (scRect.top + sc.clientTop) + sc.scrollTop;
        return { localLeft, localTop };
      });
      const m = await measure();
      total++;
      const hOk = m.h && m.h.bad === 0 && m.h.len === PW;
      const vOk = m.v && m.v.bad === 0 && m.v.len === PH;
      if (!hOk || !vOk) failures++;
      console.log(`DPR ${DPR} pos ${left},${top} scroll ${st} ${hOk && vOk ? 'OK  ' : 'FAIL'} h=${m.h?.bad}/${m.h?.len} v=${m.v?.bad}/${m.v?.len} local=${snap.localLeft.toFixed(3)},${snap.localTop.toFixed(3)} L=${setup.L},${setup.T} t=${setup.tx.toFixed(4)},${setup.ty.toFixed(4)} s=${setup.sx.toFixed(6)},${setup.sy.toFixed(6)} first=${m.first} last=${m.last} width=${m.width} vf=${m.vf} vl=${m.vl}`);
    }
  }
  await analyzerContext.close();
  await context.close();
}
console.log(`TOTAL ${total} FAILURES ${failures}`);
await browser.close();
