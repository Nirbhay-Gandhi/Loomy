import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const DPR = Number(process.env.PROBE_DPR || 1.25);
const context = await browser.newContext({
  viewport: { width: 1516, height: 698 },
  deviceScaleFactor: DPR,
});
const page = await context.newPage();

const W = 992;
const H = 1403;
const CSSW = W / DPR;
const CSSH = H / DPR;

const html = `<!doctype html><html><body style="margin:0;background:#000">
<div id="scroller" style="position:absolute;left:0;top:57px;width:1516px;height:641px;overflow:auto;background:#00c000">
  <div id="column" style="display:flex;flex-direction:column;align-items:center;width:max-content;min-width:100%;box-sizing:border-box;padding:1px 32px 28px;">
    <div id="pagerow" style="display:flex;justify-content:center;flex:none;">
      <div id="sheet" style="position:relative;flex:none;overflow:hidden;width:${CSSW}px;height:${CSSH}px;background:#ffff00">
        <canvas id="cv" width="${W}" height="${H}" style="position:absolute;left:0;top:0;display:block;width:${CSSW}px;height:${CSSH}px;transform-origin:0 0"></canvas>
      </div>
    </div>
    <div style="height:900px;flex:none"></div>
  </div>
</div>
<script>
const W = 992, H = 1403;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(cv.width, cv.height);
for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
  const o = (y * cv.width + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 0; img.data[o+1] = 0; img.data[o+2] = (y % 2) === 0 ? 255 : 0; img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);

function computeLocal() {
  const sc = document.getElementById('scroller');
  const scRect = sc.getBoundingClientRect();
  const r = cv.getBoundingClientRect();
  const originX = scRect.left + sc.clientLeft;
  const originY = scRect.top + sc.clientTop;
  return {
    scRect: { left: scRect.left, top: scRect.top, cw: sc.clientWidth, ch: sc.clientHeight, st: sc.scrollTop, sl: sc.scrollLeft },
    view: { left: r.left, top: r.top, width: r.width, height: r.height },
    local: {
      left: r.left - originX + sc.scrollLeft,
      top: r.top - originY + sc.scrollTop,
      width: r.width,
      height: r.height,
    },
    originX, originY,
  };
}

// Variant A: snap edges in scroller-local CSS coordinates; layer origin physical-snapped.
// final physical = round(originPhys) + L*DPR + tx*DPR + scaledWidth*DPR
// set tx so final integer physical; sx so final width = W.
window.__applyA = () => {
  const dpr = window.devicePixelRatio;
  cv.style.transform = 'none';
  const info = computeLocal();
  const L = Math.round(info.local.left);
  const T = Math.round(info.local.top);
  const Lw = Math.round(info.local.width);
  const Lh = Math.round(info.local.height);
  const R = L + Lw, B = T + Lh;
  const layerX = Math.round(info.originX * dpr);
  const layerY = Math.round(info.originY * dpr);
  const targetX = Math.round(layerX + L * dpr);
  const targetY = Math.round(layerY + T * dpr);
  const tx = (targetX - layerX - L * dpr) / dpr;
  const ty = (targetY - layerY - T * dpr) / dpr;
  const sx = W / (Lw * dpr);
  const sy = H / (Lh * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { ...info, L, T, R, B, Lw, Lh, layerX, layerY, targetX, targetY, tx, ty, sx, sy };
};

// Variant B: use viewport (getBoundingClientRect) coords only at current scroll.
window.__applyB = () => {
  const dpr = window.devicePixelRatio;
  cv.style.transform = 'none';
  const info = computeLocal();
  const L = Math.round(info.view.left);
  const T = Math.round(info.view.top);
  const R = Math.round(info.view.left + info.view.width);
  const B = Math.round(info.view.top + info.view.height);
  const Lw = R - L, Lh = B - T;
  const targetX = Math.round(L * dpr);
  const targetY = Math.round(T * dpr);
  const tx = (targetX / dpr) - L;
  const ty = (targetY / dpr) - T;
  const sx = W / (Lw * dpr);
  const sy = H / (Lh * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { ...info, L, T, R, B, Lw, Lh, targetX, targetY, tx, ty, sx, sy };
};

window.__reset = () => { cv.style.transform = 'none'; };
</script>
</body></html>`;

await page.setContent(html);
await page.waitForTimeout(250);

const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
const analyzer = await analyzerContext.newPage();
await analyzer.setContent('<!doctype html><html><body></body></html>');

async function measure(tag) {
  await page.waitForTimeout(120);
  const buf = await page.screenshot();
  const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
  const res = await analyzer.evaluate(async ({ dataUrl }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    function px(x, y) { const o = (y * cv.width + x) * 4; return [data[o], data[o+1], data[o+2]]; }
    function isCanvas(x, y) { const [r,g,b] = px(x, y); return g < 10 && (r > 3 || b > 3); }
    // Find top edge along column cx
    const cx = Math.floor(cv.width / 2);
    let top = -1;
    for (let y = 0; y < cv.height; y++) if (isCanvas(cx, y)) { top = y; break; }
    if (top < 0) return { error: 'no canvas visible' };
    const y = Math.min(cv.height - 5, top + 30);
    let first = -1, last = -1;
    const Rs = [];
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(px(x, y)[0]); }
    // vertical column
    const xv = first + 10;
    let vFirst = -1, vLast = -1;
    const Bs = [];
    for (let yy = 0; yy < cv.height; yy++) if (isCanvas(xv, yy)) { if (vFirst < 0) vFirst = yy; vLast = yy; Bs.push(px(xv, yy)[2]); }
    function stats(vals) {
      let devSum = 0, devMax = 0, nonPure = 0;
      for (const v of vals) { const dev = Math.min(Math.abs(v), Math.abs(v - 255)); devSum += dev; if (dev > devMax) devMax = dev; if (dev > 2) nonPure++; }
      return { nonPure, total: vals.length, devMax, avgDev: +(devSum / Math.max(1, vals.length)).toFixed(2), head: vals.slice(0, 8), tail: vals.slice(-6) };
    }
    return {
      h: { first, last, count: last - first + 1, ...stats(Rs) },
      v: { first: vFirst, last: vLast, count: vLast - vFirst + 1, ...stats(Bs) },
    };
  }, { dataUrl });
  console.log(tag, JSON.stringify(res));
  return res;
}

const modes = [
  ['none', null],
  ['A-local', () => window.__applyA()],
  ['B-view', () => window.__applyB()],
];
for (const [name, fn] of modes) {
  if (fn) console.log(name, 'apply', JSON.stringify(await page.evaluate(fn)));
  else await page.evaluate(() => window.__reset());
  await measure(name);
}

// Scrolling with variant A applied at scrollTop=0
await page.evaluate(() => window.__applyA());
for (const st of [0, 1, 2, 3, 4, 5, 19, 40, 41]) {
  await page.evaluate((v) => { document.getElementById('scroller').scrollTop = v; }, st);
  await measure(`A scrollTop=${st}`);
}
await browser.close();
