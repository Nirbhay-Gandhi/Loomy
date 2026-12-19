import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const DPR = Number(process.env.PROBE_DPR || 1.5);
const context = await browser.newContext({ viewport: { width: 1516, height: 698 }, deviceScaleFactor: DPR });
const page = await context.newPage();
const SIDEBAR_LEFT = Number(process.env.PROBE_LEFT || 0);
const SCROLL_TOP = Number(process.env.PROBE_TOP || 57);
const W = 992, H = 1403;
const CSSW = W / DPR, CSSH = H / DPR;
const html = `<!doctype html><html><head><style>
* { box-sizing: border-box; } body { margin: 0; background: #000; }
.scroller { position: absolute; left: ${SIDEBAR_LEFT}px; top: ${SCROLL_TOP}px; width: ${1516 - SIDEBAR_LEFT}px; height: 641px; overflow: auto; background: #00c000; }
.content { position: relative; width: 4000px; height: 1500px; background: #00c000; }
.sheet { position: absolute; left: 0px; top: 0px; width: ${CSSW}px; height: ${CSSH}px; background: #ffff00; overflow: hidden; }
.inner { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas { position: absolute; left: 0; top: 0; display: block; width: ${CSSW}px; height: ${CSSH}px; transform-origin: 0 0; }
</style></head><body>
<div id="scroller" class="scroller"><div class="content"><div id="sheet" class="sheet"><div class="inner"><canvas id="cv" width="${W}" height="${H}"></canvas></div></div></div></div>
<script>
const W = ${W}, H = ${H};
const cv = document.getElementById('cv');
const sc = document.getElementById('scroller');
const sheet = document.getElementById('sheet');
const ctx = cv.getContext('2d');
const img = ctx.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4;
  img.data[o] = (x % 2) === 0 ? 255 : 0; img.data[o+1] = 0; img.data[o+2] = (y % 2) === 0 ? 255 : 0; img.data[o+3] = 255;
}
ctx.putImageData(img, 0, 0);
window.__set = (localLeft, localTop) => {
  // Sheet positioned inside content (scrolled to 0).
  sheet.style.left = localLeft + 'px';
  sheet.style.top = localTop + 'px';
  sc.scrollTop = 0; sc.scrollLeft = 0;
};
window.__apply = (tx, ty, physW, physH) => {
  const dpr = window.devicePixelRatio;
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + (physW / (Math.round(cv.getBoundingClientRect().width || 1) * dpr)) + ',' + (physH / (Math.round(cv.getBoundingClientRect().height || 1) * dpr)) + ')';
};
window.__raw = (localLeft, localTop, tx, ty, sx, sy) => {
  sheet.style.left = localLeft + 'px'; sheet.style.top = localTop + 'px';
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
};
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
    const y = top + 30;
    const vals = [];
    let first = -1, last = -1;
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; vals.push(px(x, y)[0]); }
    let bad = 0, maxDev = 0;
    for (const v of vals) { const d = Math.min(Math.abs(v), Math.abs(v - 255)); if (d > maxDev) maxDev = d; if (d > 2) bad++; }
    return { bad, len: vals.length, maxDev, first, last, head: vals.slice(0, 5) };
  }, { dataUrl });
}

const localLefts = (process.env.PROBE_LOCALS || '100.0,100.1,100.4,100.7,100.9').split(',').map(Number);
const roundSx = W / (Math.round(CSSW * 1000) / 1000 * DPR);
// Use exact roundCSS scale: RoundToLayoutUnit width will be 661.328125 -> Math.round(r.width)=661
const rw = 661;
const sx = W / (rw * DPR), sy = H / (Math.round(CSSH) * DPR);
console.log('DPR', DPR, 'CSSW', CSSW, 'sx', sx.toFixed(6));
for (const ll of localLefts) {
  const crisp = [];
  const rows = [];
  for (let tx = 0; tx <= 1.401; tx += 0.02) {
    const t = Math.round(tx * 1000) / 1000;
    await page.evaluate(([ll, t, sx, sy]) => window.__raw(ll, 1, t, 0.3, sx, sy), [ll, t, sx, sy]);
    const m = await measure();
    rows.push({ t, bad: m.bad, first: m.first });
    if (m.bad === 0) crisp.push(t);
  }
  // group near-crisp intervals
  console.log(`localLeft=${ll} crisp tx: [${crisp.join(', ')}] best=${JSON.stringify([...rows].sort((a,b)=>a.bad-b.bad).slice(0,2))}`);
}
await browser.close();
