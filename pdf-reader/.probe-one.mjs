import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const DPR = Number(process.env.P_DPR || 1);
const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
const page = await context.newPage();
const CSSW = 793.65, CSSH = 1122.45, PW = Math.round(CSSW * DPR), PH = Math.round(CSSH * DPR);
const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: 0px; top: 0px; width: 1516px; height: 641px; overflow: auto; background: #00c000; }
.pages { display: flex; flex-direction: column; align-items: center; gap: 22px; width: max-content; min-width: 100%; padding: 1px 32px 28px; }
.page { flex: none; display: flex; justify-content: center; }
.sheet { position: relative; flex: none; overflow: hidden; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; }
.host { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
canvas { position: absolute; left: 0; top: 0; display: block; width: 100%; height: 100%; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="pages"><div class="page"><div class="sheet"><div id="host" class="host"><canvas id="cv" width="${PW}" height="${PH}"></canvas></div></div></div><div style="height:900px;width:1px;flex:none"></div></div></div>
<script>
const PW = ${PW}, PH = ${PH};
const cv = document.getElementById('cv'); const sc = document.getElementById('scroller'); const host = document.getElementById('host');
const ctx = cv.getContext('2d'); const img = ctx.createImageData(PW, PH);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const o = (y * PW + x) * 4; img.data[o] = (x % 2) === 0 ? 255 : 20; img.data[o+1] = 0; img.data[o+2] = (y % 2) === 0 ? 255 : 20; img.data[o+3] = 255; }
ctx.putImageData(img, 0, 0);
window.__setup = (left, top) => {
  sc.style.left = left + 'px'; sc.style.top = top + 'px'; sc.style.width = (innerWidth - left) + 'px';
  cv.style.transform = 'none';
  const dpr = window.devicePixelRatio;
  const scRect = sc.getBoundingClientRect(); const hr = host.getBoundingClientRect();
  const localLeft = hr.left - (scRect.left + sc.clientLeft) + sc.scrollLeft;
  const localTop = hr.top - (scRect.top + sc.clientTop) + sc.scrollTop;
  const L = Math.round(localLeft), T = Math.round(localTop);
  const tx = (Math.round(L * dpr) - L * dpr) / dpr;
  const ty = (Math.round(T * dpr) - T * dpr) / dpr;
  const Wc = Math.max(1, Math.round(hr.width)), Hc = Math.max(1, Math.round(hr.height));
  const sx = PW / (Wc * dpr), sy = PH / (Hc * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  const cr = cv.getBoundingClientRect();
  return { dpr, localLeft, localTop, hr: { l: hr.left, t: hr.top, w: hr.width, h: hr.height }, Wc, Hc, tx, ty, sx, sy, cr: { l: cr.left, t: cr.top, w: cr.width, h: cr.height }, tf: getComputedStyle(cv).transform };
};
</script></body></html>`;
await page.setContent(html);
await page.waitForTimeout(200);
const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
const analyzer = await analyzerContext.newPage();
await analyzer.setContent('<!doctype html><html><body></body></html>');
for (const [left, top] of (process.env.P_POS || '0,57;199.5,57.4;197.8,56.5;198.390625,57').split(';').map((s) => s.split(',').map(Number))) {
  const info = await page.evaluate(([l, t]) => window.__setup(l, t), [left, top]);
  await page.waitForTimeout(80);
  const buf = await page.screenshot();
  const dataUrl = 'data:image/png;base64,' + buf.toString('base64');
  const res = await analyzer.evaluate(async ({ dataUrl }) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
    const W = cv.width, H = cv.height; const data = ctx.getImageData(0, 0, W, H).data;
    const px = (x, y) => { const o = (y * W + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
    const isC = (x, y) => { const [r, g, b] = px(x, y); return g < 60 && (r > 12 || b > 12); };
    // vertical column x center
    const x = Math.floor(W / 2);
    let y0 = -1, y1 = -1; for (let y = 0; y < H; y++) if (isC(x, y)) { if (y0 < 0) y0 = y; y1 = y; }
    const blues = []; for (let y = y0; y <= y1; y++) blues.push(px(x, y)[2]);
    let vBad = 0, vDev = 0; for (let i = 2; i < blues.length - 2; i++) { const d = Math.min(Math.abs(blues[i] - 255), Math.abs(blues[i] - 20)); if (d > vDev) vDev = d; if (d > 2) vBad++; }
    // horizontal row y=200 CSS * dpr? choose y=200 physical inside
    const y = 200; let x0 = -1, x1 = -1; for (let xx = 0; xx < W; xx++) if (isC(xx, y)) { if (x0 < 0) x0 = xx; x1 = xx; }
    const reds = []; for (let xx = x0; xx <= x1; xx++) reds.push(px(xx, y)[0]);
    let hBad = 0, hDev = 0; for (let i = 2; i < reds.length - 2; i++) { const d = Math.min(Math.abs(reds[i] - 255), Math.abs(reds[i] - 20)); if (d > hDev) hDev = d; if (d > 2) hBad++; }
    return { vBad, vDev, vN: blues.length, y0, y1, hBad, hDev, hN: reds.length, x0, x1, blueHead: blues.slice(0, 12), blueTail: blues.slice(-8) };
  }, { dataUrl });
  console.log('POS', left, top, JSON.stringify(info));
  console.log('  RES', JSON.stringify(res));
}
await browser.close();
