import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const DPRS = (process.env.PROBE_DPRS || '1.25,1.5,1.75,2').split(',').map(Number);
const CSSW = 793.65, CSSH = 1122.45;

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
window.__set = (left, top, marginX) => {
  sc.style.left = left + 'px'; sc.style.top = top + 'px'; sc.style.width = (innerWidth - left) + 'px';
  document.querySelector('.page').style.marginLeft = marginX + 'px';
  cv.style.transform = 'none';
  const dpr = window.devicePixelRatio;
  const scRect = sc.getBoundingClientRect();
  const hr = host.getBoundingClientRect();
  const localLeft = hr.left - (scRect.left + sc.clientLeft) + sc.scrollLeft;
  const localTop = hr.top - (scRect.top + sc.clientTop) + sc.scrollTop;
  const Wc = Math.max(1, Math.round(hr.width));
  const Hc = Math.max(1, Math.round(hr.height));
  return { localLeft, localTop, Wc, Hc, scLeft: scRect.left, hrLeft: hr.left, hrTop: hr.top };
};
window.__apply = (tx, ty, sx, sy) => {
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
};
</script></body></html>`;
  await page.setContent(html);
  await page.waitForTimeout(200);
  const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
  const analyzer = await analyzerContext.newPage();
  await analyzer.setContent('<!doctype html><html><body></body></html>');

  async function measure(DPR) {
    await page.waitForTimeout(30);
    const buf = await page.screenshot();
    const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
    return analyzer.evaluate(async ({ dataUrl, DPR }) => {
      const img = new Image(); img.src = dataUrl; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
      const W = cv.width, H = cv.height;
      const data = ctx.getImageData(0, 0, W, H).data;
      const px = (x, y) => { const o = (y * W + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
      const isC = (x, y) => { const [r, g, b] = px(x, y); return g < 60 && (r > 12 || b > 12); };
      function stats(vals) {
        let bad = 0, maxDev = 0;
        const n = vals.length;
        for (let i = 2; i < n - 2; i++) {
          const v = vals[i];
          const d = Math.min(Math.abs(v - 255), Math.abs(v - 20));
          if (d > maxDev) maxDev = d;
          if (d > 2) bad++;
        }
        return { bad, maxDev, n };
      }
      // Horizontal: contiguous canvas segment on row y=200 CSS
      const y = Math.round(200 * DPR);
      let x0 = -1, x1 = -1;
      for (let x = 0; x < W; x++) if (isC(x, y)) { if (x0 < 0) x0 = x; x1 = x; }
      const rowVals = [];
      for (let x = x0; x <= x1; x++) rowVals.push(px(x, y)[0]);
      // Vertical: contiguous canvas segment around column x=center, starting from top
      const x = Math.floor(W / 2);
      let y0 = -1, y1 = -1;
      for (let yy = 0; yy < H; yy++) if (isC(x, yy)) { if (y0 < 0) y0 = yy; y1 = yy; }
      const colVals = [];
      for (let yy = y0; yy <= y1; yy++) colVals.push(px(x, yy)[2]);
      return { h: { ...stats(rowVals), x0, x1 }, v: { ...stats(colVals), y0, y1 } };
    }, { dataUrl, DPR });
  }

  const positions = [
    [0, 57, 0],
    [0, 57, 0.1],
    [0, 57, 0.3],
    [197.8, 56.5, 0],
    [198.390625, 57, 0],
    [199.5, 57.4, 0],
    [200.9, 56.1, 0],
  ];

  for (const [left, top, marginX] of positions) {
    const info = await page.evaluate(([l, t, m]) => window.__set(l, t, m), [left, top, marginX]);
    const dpr = DPR;
    const sx = PW / (info.Wc * dpr), sy = PH / (info.Hc * dpr);
    const candidates = [];
    for (const [name, L] of [
      ['floor', Math.floor(info.localLeft)],
      ['round', Math.round(info.localLeft)],
      ['ceil', Math.ceil(info.localLeft)],
      ['floor0', Math.floor(info.localLeft) + 0.00001],
    ]) {
      const tx = (Math.round(L * dpr) - L * dpr) / dpr;
      candidates.push([name, tx]);
    }
    // Also brute tx around
    for (let k = -30; k <= 30; k++) candidates.push(['raw' + (k * 0.02).toFixed(2), (k * 0.02)]);
    // Vertical candidates
    const T_floor = Math.floor(info.localTop), T_round = Math.round(info.localTop);
    const tyF = (Math.round(T_floor * dpr) - T_floor * dpr) / dpr;
    const tyR = (Math.round(T_round * dpr) - T_round * dpr) / dpr;
    const vcands = [['floor', tyF], ['round', tyR]];

    // Find crisp horizontal candidates using a fixed ty that is likely crisp
    const crispTx = [];
    for (const [name, tx] of candidates) {
      if (!name.startsWith('raw') && !['floor', 'round', 'ceil'].includes(name)) continue;
      await page.evaluate(([tx, ty, sx, sy]) => window.__apply(tx, ty, sx, sy), [tx, tyF, sx, sy]);
      const m = await measure(DPR);
      if (m.h.bad === 0) crispTx.push([name, tx.toFixed(4), m.h.n]);
    }
    // Vertical
    const crispTy = [];
    // pick a tx likely crisp for horizontal while testing ty (arbitrary vertical-independent)
    const useTx = crispTx.length ? parseFloat(crispTx[0][1]) : 0;
    for (const [name, ty] of vcands) {
      await page.evaluate(([tx, ty, sx, sy]) => window.__apply(tx, ty, sx, sy), [useTx, ty, sx, sy]);
      const m = await measure(DPR);
      crispTy.push([name, ty.toFixed(4), m.v.bad]);
    }
    const roundTx = candidates.find((c) => c[0] === 'round')[1];
    const floorTx = candidates.find((c) => c[0] === 'floor')[1];
    await page.evaluate(([tx, ty, sx, sy]) => window.__apply(tx, ty, sx, sy), [roundTx, tyR, sx, sy]);
    const mR = await measure(DPR);
    console.log(`DPR ${dpr} pos ${left},${top},m${marginX} local=${info.localLeft.toFixed(3)},${info.localTop.toFixed(3)} Wc=${info.Wc} Hc=${info.Hc} | txFloor=${floorTx.toFixed(3)} txRound=${roundTx.toFixed(3)} roundH=${mR.h.bad}/${mR.h.n} roundV=${mR.v.bad}/${mR.v.n} | crispTx=${JSON.stringify(crispTx.slice(0, 8))} crispTy=${JSON.stringify(crispTy)}`);
  }
  await analyzerContext.close();
  await context.close();
}
await browser.close();
