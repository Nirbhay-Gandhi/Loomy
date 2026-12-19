import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const DPR = 1.25;
const context = await browser.newContext({
  viewport: { width: 1516, height: 698 },
  deviceScaleFactor: DPR,
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));

const W = 992, H = 1403;
const CSSW = W / DPR, CSSH = H / DPR;

const html = `<!doctype html><html><head><style>
.reading-view { position: absolute; inset: 0; overflow: auto; }
.book-scroll { position: absolute; left: 0; top: 57px; width: 1516px; height: 641px; overflow: auto; background: #00c000; }
.book-centerer { display: flex; align-items: center; justify-content: center; width: max-content; min-width: 100%; height: max-content; min-height: 100%; padding: 1px 72px; box-sizing: border-box; }
.book-animator { display: flex; align-items: center; justify-content: center; flex: none; }
.book-stage { display: flex; align-items: center; justify-content: center; flex: none; gap: 14px; }
.book-page { display: flex; align-items: center; justify-content: center; flex: none; }
.pdf-page-sheet { position: relative; flex: none; overflow: hidden; background: #ffff00; }
.pdf-page-sheet > .react-pdf__Page { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #ffff00; }
canvas.cv { position: absolute; left: 0; top: 0; display: block; transform-origin: 0 0; }
.modern .book-animator { will-change: transform, opacity; }
.modern .book-animator--next { animation: book-enter-next 260ms cubic-bezier(0.2, 0.74, 0.24, 1) both; }
@keyframes book-enter-next { from { opacity: 0.25; transform: translate3d(38px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
.clean .book-animator--next { animation: book-enter-next2 260ms cubic-bezier(0.2, 0.74, 0.24, 1) both; }
@keyframes book-enter-next2 { from { opacity: 0.25; transform: translate3d(38px, 0, 0); } to { opacity: 1; transform: none; } }
</style></head><body style="margin:0;background:#000">
<div id="scroller" class="book-scroll modern">
  <div class="book-centerer">
    <div id="animator" class="book-animator book-animator--next">
      <div class="book-stage">
        <div class="book-page">
          <div id="sheet" class="pdf-page-sheet" style="width:${CSSW}px;height:${CSSH}px">
            <div class="react-pdf__Page">
              <canvas id="cv" class="cv" width="${W}" height="${H}" style="width:${CSSW}px;height:${CSSH}px"></canvas>
            </div>
          </div>
        </div>
      </div>
    </div>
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

window.__apply = () => {
  const sc = document.getElementById('scroller');
  const dpr = window.devicePixelRatio;
  cv.style.transform = 'none';
  const scRect = sc.getBoundingClientRect();
  const originX = scRect.left + sc.clientLeft;
  const originY = scRect.top + sc.clientTop;
  const r = cv.getBoundingClientRect();
  const localLeft = r.left - originX + sc.scrollLeft;
  const localTop = r.top - originY + sc.scrollTop;
  const L = Math.round(localLeft), T = Math.round(localTop);
  const Lw = Math.max(1, Math.round(r.width)), Lh = Math.max(1, Math.round(r.height));
  const tx = (Math.round(L * dpr) - L * dpr) / dpr;
  const ty = (Math.round(T * dpr) - T * dpr) / dpr;
  const sx = W / (Lw * dpr), sy = H / (Lh * dpr);
  cv.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  return { scRect: { left: scRect.left, top: scRect.top, st: sc.scrollTop }, view: { left: r.left, top: r.top, w: r.width, h: r.height }, localLeft, localTop, L, T, Lw, Lh, tx, ty, sx, sy, animTransform: getComputedStyle(document.getElementById('animator')).transform };
};
window.__restartAnim = () => {
  const a = document.getElementById('animator');
  a.classList.remove('book-animator--next');
  void a.offsetWidth;
  a.classList.add('book-animator--next');
};
window.__removeAnim = () => { document.getElementById('animator').classList.remove('book-animator--next'); };
</script>
</body></html>`;

await page.setContent(html);
await page.waitForTimeout(600);

const analyzerContext = await browser.newContext({ viewport: { width: 300, height: 200 }, deviceScaleFactor: 1 });
const analyzer = await analyzerContext.newPage();
await analyzer.setContent('<!doctype html><html><body></body></html>');

async function measure(tag) {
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
    const cx = Math.floor(cv.width / 2);
    let top = -1;
    for (let y = 0; y < cv.height; y++) if (isCanvas(cx, y)) { top = y; break; }
    if (top < 0) return { error: 'no canvas' };
    const y = Math.min(cv.height - 5, top + 30);
    let first = -1, last = -1; const Rs = [];
    for (let x = 0; x < cv.width; x++) if (isCanvas(x, y)) { if (first < 0) first = x; last = x; Rs.push(px(x, y)[0]); }
    const xv = first + 10;
    let vFirst = -1, vLast = -1; const Bs = [];
    for (let yy = 0; yy < cv.height; yy++) if (isCanvas(xv, yy)) { if (vFirst < 0) vFirst = yy; vLast = yy; Bs.push(px(xv, yy)[2]); }
    function stats(vals) {
      let devSum = 0, devMax = 0, nonPure = 0;
      for (const v of vals) { const dev = Math.min(Math.abs(v), Math.abs(v - 255)); devSum += dev; if (dev > devMax) devMax = dev; if (dev > 2) nonPure++; }
      return { nonPure, total: vals.length, devMax, avgDev: +(devSum / Math.max(1, vals.length)).toFixed(2), head: vals.slice(0, 8), tail: vals.slice(-4) };
    }
    return { h: { first, last, count: last - first + 1, ...stats(Rs) }, v: { first: vFirst, last: vLast, count: vLast - vFirst + 1, ...stats(Bs) } };
  }, { dataUrl });
  console.log(tag, JSON.stringify(res));
  return res;
}

// Scenario 1: modern CSS (will-change + both fill with translate3d(0,0,0)), after animation finished.
console.log('apply modern', JSON.stringify(await page.evaluate(() => window.__apply())));
await page.waitForTimeout(150);
await measure('modern-after-anim');
// restart animation; wait 400ms; measure again
await page.evaluate(() => window.__restartAnim());
await page.waitForTimeout(500);
console.log('apply modern2', JSON.stringify(await page.evaluate(() => window.__apply())));
await page.waitForTimeout(150);
await measure('modern-after-anim2');

// Scenario 2: clean CSS (no will-change, to { transform: none })
await page.evaluate(() => {
  document.getElementById('scroller').className = 'book-scroll clean';
  document.getElementById('animator').className = 'book-animator';
});
await page.waitForTimeout(100);
await page.evaluate(() => window.__restartAnim());
await page.waitForTimeout(500);
console.log('apply clean', JSON.stringify(await page.evaluate(() => window.__apply())));
await page.waitForTimeout(150);
await measure('clean-after-anim');

// Scenario 3: clean CSS + remove animation class entirely
await page.evaluate(() => window.__removeAnim());
await page.waitForTimeout(100);
console.log('apply clean2', JSON.stringify(await page.evaluate(() => window.__apply())));
await page.waitForTimeout(150);
await measure('clean-noanim');

// Scenario 4: modern CSS + remove animation class entirely (will-change remains)
await page.evaluate(() => {
  document.getElementById('scroller').className = 'book-scroll modern';
  document.getElementById('animator').className = 'book-animator';
});
await page.waitForTimeout(100);
console.log('apply willchange-only', JSON.stringify(await page.evaluate(() => window.__apply())));
await page.waitForTimeout(150);
await measure('willchange-only');

await browser.close();
