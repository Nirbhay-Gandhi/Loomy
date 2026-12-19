import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const DPR = Number(process.env.PROBE_DPR || 1.25);
const SIDEBAR_LEFT = Number(process.env.PROBE_LEFT || 198);
const SCROLL_TOP = Number(process.env.PROBE_TOP || 57);
const context = await browser.newContext({
  viewport: { width: 1516, height: 698 },
  deviceScaleFactor: DPR,
});
const page = await context.newPage();

// Natural page sheet is 992 x 1403 physical pixels (A4 at 100%, DPR 1.25):
// 793.6 x 1122.4 CSS px. Simulate sidebar offset + centered column.
const W = 992;
const H = 1403;
const CSSW = W / DPR;
const CSSH = H / DPR;
const scrollerW = 1516 - SIDEBAR_LEFT;

const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; }
body { margin: 0; background: #000; }
.scroller { position: absolute; left: ${SIDEBAR_LEFT}px; top: ${SCROLL_TOP}px; width: ${scrollerW}px; height: 641px; overflow: auto; background: #00c000; }
.centerer { display: flex; align-items: center; justify-content: center; width: max-content; min-width: 100%; height: max-content; min-height: 100%; padding: 1px 32px 28px; }
.row { display: flex; align-items: center; justify-content: center; flex: none; will-change: transform, opacity; }
.stage { display: flex; align-items: center; justify-content: center; flex: none; gap: 14px; }
.page { display: flex; align-items: center; justify-content: center; flex: none; }
.sheet { position: relative; flex: none; overflow: hidden; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; }
.inner { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas { position: absolute; left: 0; top: 0; display: block; width: ${CSSW}px; height: ${CSSH}px; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller">
  <div class="centerer">
    <div class="row">
      <div class="stage">
        <div class="page">
          <div class="sheet">
            <div class="inner">
              <canvas id="cv" width="${W}" height="${H}"></canvas>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div style="height:900px;flex:none"></div>
  </div>
</div>
<script>
const W = ${W}, H = ${H};
const cv = document.getElementById('cv');
const sc = document.getElementById('scroller');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 0;
  img.data[o+1] = 0;
  img.data[o+2] = (y % 2) === 0 ? 255 : 0;
  img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);

function baseInfo() {
  cv.style.transform = 'none';
  const scRect = sc.getBoundingClientRect();
  const r = cv.getBoundingClientRect();
  const originX = scRect.left + sc.clientLeft;
  const originY = scRect.top + sc.clientTop;
  return {
    dpr: window.devicePixelRatio,
    scRect: { left: scRect.left, top: scRect.top, w: scRect.width, h: scRect.height },
    r: { left: r.left, top: r.top, w: r.width, h: r.height },
    originX, originY,
    localLeft: r.left - originX + sc.scrollLeft,
    localTop: r.top - originY + sc.scrollTop,
    st: sc.scrollTop,
  };
}

window.__apply = (mode) => {
  const i = baseInfo();
  const dpr = i.dpr;
  let tx = 0, ty = 0, sx = 1, sy = 1;
  if (mode === 'none') {
    // nothing
  } else if (mode === 'localCSS') {
    const L = Math.round(i.localLeft), T = Math.round(i.localTop);
    const Lw = Math.max(1, Math.round(i.r.w)), Lh = Math.max(1, Math.round(i.r.h));
    tx = (Math.round(L * dpr) - L * dpr) / dpr;
    ty = (Math.round(T * dpr) - T * dpr) / dpr;
    sx = W / (Lw * dpr); sy = H / (Lh * dpr);
  } else if (mode === 'viewExact') {
    const X = Math.round(i.r.left * dpr), Y = Math.round(i.r.top * dpr);
    tx = X / dpr - i.r.left;
    ty = Y / dpr - i.r.top;
    sx = W / (i.r.w * dpr); sy = H / (i.r.h * dpr);
  } else if (mode === 'viewExactIntSize') {
    const X = Math.round(i.r.left * dpr), Y = Math.round(i.r.top * dpr);
    const Wc = Math.round(i.r.w), Hc = Math.round(i.r.h);
    tx = X / dpr - i.r.left;
    ty = Y / dpr - i.r.top;
    sx = W / (Wc * dpr); sy = H / (Hc * dpr);
  } else if (mode === 'viewCSS') {
    const L = Math.round(i.r.left), T = Math.round(i.r.top);
    const Lw = Math.max(1, Math.round(i.r.w)), Lh = Math.max(1, Math.round(i.r.h));
    tx = (Math.round(L * dpr) - L * dpr) / dpr - (i.r.left - L);
    ty = (Math.round(T * dpr) - T * dpr) / dpr - (i.r.top - T);
    sx = W / (Lw * dpr); sy = H / (Lh * dpr);
  } else if (mode === 'localExact') {
    const X = Math.round(i.localLeft * dpr), Y = Math.round(i.localTop * dpr);
    tx = X / dpr - i.localLeft;
    ty = Y / dpr - i.localTop;
    sx = W / (i.r.w * dpr); sy = H / (i.r.h * dpr);
  }
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { ...i, tx, ty, sx, sy };
};

window.__scrollTo = (v) => { sc.scrollTop = v; };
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
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    function px(x, y) { const o = (y * cv.width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; }
    function isCanvas(x, y) { const [r, g, b] = px(x, y); return g < 10 && (r > 3 || b > 3); }
    const cx = Math.floor(cv.width / 2);
    let top = -1;
    for (let y = 0; y < cv.height; y++) if (isCanvas(cx, y)) { top = y; break; }
    if (top < 0) return { error: 'no canvas' };
    const y = Math.min(cv.height - 5, top + 30);
    let first = -1, last = -1;
    const Rs = [];
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(px(x, y)[0]); }
    const xv = first + 10;
    let vFirst = -1, vLast = -1;
    const Bs = [];
    for (let yy = 0; yy < cv.height; yy++) if (isCanvas(xv, yy)) { if (vFirst < 0) vFirst = yy; vLast = yy; Bs.push(px(xv, yy)[2]); }
    function stats(vals) {
      let devSum = 0, devMax = 0, nonPure = 0;
      for (const v of vals) { const dev = Math.min(Math.abs(v), Math.abs(v - 255)); devSum += dev; if (dev > devMax) devMax = dev; if (dev > 2) nonPure++; }
      return { nonPure, total: vals.length, devMax, avgDev: +(devSum / Math.max(1, vals.length)).toFixed(2), head: vals.slice(0, 8), tail: vals.slice(-4) };
    }
    return { h: { first, last, count: last - first + 1, ...stats(Rs) }, v: { first: vFirst, last: vLast, count: vLast - vFirst + 1, ...stats(Bs) } };
  }, { dataUrl });
  const hs = res.h ? `h pure=${res.h.nonPure === 0} [${res.h.first}..${res.h.last}] dev=${res.h.devMax} head=${res.h.head.join(',')}` : '';
  const vs = res.v ? `v pure=${res.v.nonPure === 0} [${res.v.first}..${res.v.last}] dev=${res.v.devMax} head=${res.v.head.join(',')}` : '';
  console.log(`${tag}: ${res.error || hs + ' | ' + vs}`);
  return res;
}

console.log('DPR', DPR, 'left', SIDEBAR_LEFT, 'top', SCROLL_TOP);
for (const mode of ['none', 'localCSS', 'viewExact', 'viewExactIntSize', 'viewCSS', 'localExact']) {
  const info = await page.evaluate((m) => window.__apply(m), mode);
  console.log(mode, 'info', JSON.stringify({ r: info.r, local: [info.localLeft, info.localTop], origin: [info.originX, info.originY], tx: +info.tx.toFixed(4), ty: +info.ty.toFixed(4), sx: +info.sx.toFixed(6), sy: +info.sy.toFixed(6) }));
  await measure(mode);
}

for (const mode of ['localCSS', 'viewExact', 'viewExactIntSize', 'viewCSS']) {
  await page.evaluate(() => window.__scrollTo(0));
  await page.evaluate((m) => window.__apply(m), mode);
  for (const st of [0, 1, 2, 3, 5, 19, 41]) {
    await page.evaluate((v) => window.__scrollTo(v), st);
    await measure(`${mode} scroll=${st}`);
  }
}
await browser.close();
