import { chromium } from 'playwright-core';

const sample = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode\\sample-a4.pdf';
const out = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const context = await browser.newContext({
  viewport: { width: 1516, height: 698 },
  deviceScaleFactor: 1.25,
});
const page = await context.newPage();
page.on('pageerror', (err) => console.log('PAGEERROR', err.message));
await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
await page.setInputFiles('[data-testid="file-input"]', sample);
await page.waitForSelector('.pdf-page-sheet canvas', { timeout: 30000 });
await page.waitForTimeout(600);

// Set zoom 100%.
const zoom = page.locator('[data-testid="zoom-input"]');
await zoom.click();
await zoom.fill('100');
await zoom.press('Enter');
await page.waitForTimeout(1200);

async function info(label) {
  const data = await page.evaluate(() => {
    const sheet = document.querySelector('.pdf-page-sheet');
    const canvas = sheet?.querySelector('canvas');
    const inner = sheet?.querySelector('.react-pdf__Page');
    const textLayer = sheet?.querySelector('.react-pdf__Page__textContent');
    if (!sheet || !canvas) return null;
    const sr = sheet.getBoundingClientRect();
    const cr = canvas.getBoundingClientRect();
    const ir = inner?.getBoundingClientRect();
    const dpr = window.devicePixelRatio;
    return {
      dpr,
      zoom: document.querySelector('[data-testid="zoom-input"]')?.value,
      sheet: { x: sr.x, y: sr.y, w: sr.width, h: sr.height },
      inner: ir ? { x: ir.x, y: ir.y, w: ir.width, h: ir.height } : null,
      canvas: {
        attrW: canvas.width,
        attrH: canvas.height,
        styleW: canvas.style.width,
        styleH: canvas.style.height,
        rectX: cr.x,
        rectY: cr.y,
        rectW: cr.width,
        rectH: cr.height,
        physicalX: cr.x * dpr,
        physicalY: cr.y * dpr,
        physicalW: cr.width * dpr,
        physicalH: cr.height * dpr,
      },
      textLayerColor: textLayer ? getComputedStyle(textLayer).color : null,
      textSpanColor: textLayer?.querySelector('span')
        ? getComputedStyle(textLayer.querySelector('span')).color
        : null,
      visibility: getComputedStyle(canvas).visibility,
    };
  });
  console.log(`\n=== ${label} ===\n${JSON.stringify(data, null, 2)}`);
  return data;
}

const d0 = await info('A current');

async function shot(name) {
  const clip = await page.evaluate(() => {
    const sr = document.querySelector('.pdf-page-sheet').getBoundingClientRect();
    return { x: Math.max(0, sr.x), y: Math.max(0, sr.y), width: Math.min(sr.width, 330), height: Math.min(sr.height, 190) };
  });
  await page.screenshot({ path: `${out}\\${name}`, clip });
}
await shot('blur-A-current.png');

// B: snap the sheet to device-pixel grid without changing canvas size.
await page.evaluate(() => {
  const sheet = document.querySelector('.pdf-page-sheet');
  const dpr = window.devicePixelRatio;
  const r = sheet.getBoundingClientRect();
  const dx = (Math.round(r.left * dpr) - r.left * dpr) / dpr;
  const dy = (Math.round(r.top * dpr) - r.top * dpr) / dpr;
  sheet.style.position = 'relative';
  sheet.style.left = `${dx}px`;
  sheet.style.top = `${dy}px`;
  window.__snap = { dx, dy };
});
console.log('snap offsets', await page.evaluate(() => window.__snap));
await info('B snapped only');
await shot('blur-B-snapped.png');

// C: after snap, also make the canvas bitmap map 1:1 to device pixels.
await page.evaluate(() => {
  const sheet = document.querySelector('.pdf-page-sheet');
  const canvas = sheet.querySelector('canvas');
  const dpr = window.devicePixelRatio;
  const r = canvas.getBoundingClientRect();
  // Re-read the possibly shifted position after snap
  const cr = canvas.getBoundingClientRect();
  const cdx = (Math.round(cr.left * dpr) - cr.left * dpr) / dpr;
  const cdy = (Math.round(cr.top * dpr) - cr.top * dpr) / dpr;
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  canvas.style.position = 'relative';
  canvas.style.left = `${cdx}px`;
  canvas.style.top = `${cdy}px`;
  window.__csnap = { cdx, cdy, left: cr.left, top: cr.top };
});
console.log('canvas snap', await page.evaluate(() => window.__csnap));
await info('C 1:1 canvas');
await shot('blur-C-1to1.png');

await browser.close();
