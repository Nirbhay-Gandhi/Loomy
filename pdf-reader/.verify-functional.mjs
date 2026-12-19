import { chromium } from 'playwright-core';

const sample = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode\\sample-multi.pdf';
const out = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode';
const errors = [];

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const context = await browser.newContext({
  viewport: { width: 1516, height: 698 },
  deviceScaleFactor: 1.25,
});
const page = await context.newPage();
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
await page.setInputFiles('[data-testid="file-input"]', sample);
await page.waitForSelector('.pdf-page-sheet canvas', { timeout: 30000 });
await page.waitForTimeout(600);

// 1) Default view: toolbar->page gap should be 3px and page gap visible.
const geometry = await page.evaluate(() => {
  const sheet = document.querySelector('.pdf-page-sheet');
  const sheetRect = sheet.getBoundingClientRect();
  const toolbar = document.querySelector('.main-toolbar');
  const toolbarRect = toolbar.getBoundingClientRect();
  const cont = document.querySelector('.continuous-pages');
  const contStyle = getComputedStyle(cont);
  return {
    sheetTop: sheetRect.top,
    toolbarBottom: toolbarRect.bottom,
    gap: sheetRect.top - toolbarRect.bottom,
    rowGap: contStyle.rowGap,
    paddingTop: contStyle.paddingTop,
  };
});
console.log('geometry', JSON.stringify(geometry));

// 2) Rotate 90° — canvas must re-render with swapped dims and stay crisp/aligned.
await page.click('[data-testid="rotate-right"]');
await page.waitForTimeout(800);
const rotated = await page.evaluate(() => {
  const sheet = document.querySelector('.pdf-page-sheet');
  const canvas = sheet.querySelector('.pdf-page-canvas');
  const text = sheet.querySelector('.react-pdf__Page__textContent');
  const r = sheet.getBoundingClientRect();
  return {
    sheetW: r.width,
    sheetH: r.height,
    canvasAttrW: canvas.width,
    canvasAttrH: canvas.height,
    transform: getComputedStyle(canvas).transform,
    textW: text?.getBoundingClientRect().width,
    textH: text?.getBoundingClientRect().height,
    rotation: sheet.dataset.displayRotation,
  };
});
console.log('rotated', JSON.stringify(rotated));
await page.screenshot({ path: `${out}\\verify-rotated90.png` });

// Rotate back to 0.
await page.click('[data-testid="rotate-right"]'); // 180
await page.click('[data-testid="rotate-right"]'); // 270
await page.click('[data-testid="rotate-right"]'); // 0
await page.waitForTimeout(800);

// 3) Zoom in to 150% — canvas must re-render larger.
const zoom = page.locator('[data-testid="zoom-input"]');
await zoom.click({ clickCount: 3 });
await zoom.fill('150');
await zoom.press('Enter');
await page.waitForTimeout(1200);
const zoomed = await page.evaluate(() => {
  const canvas = document.querySelector('.pdf-page-canvas');
  return { w: canvas.width, h: canvas.height, transform: getComputedStyle(canvas).transform };
});
console.log('zoomed150', JSON.stringify(zoomed));

// 4) Fit-width button.
await page.click('[data-testid="fit-width"]');
await page.waitForTimeout(800);
const fitted = await page.evaluate(() => document.querySelector('[data-testid="zoom-input"]').value);
console.log('fit-width zoom =', fitted);

// 5) Book mode (single page) + page turn animation snap.
await page.click('[data-testid="mode-single"]');
await page.waitForTimeout(600);
const single = await page.evaluate(() => {
  const canvas = document.querySelector('.pdf-page-sheet .pdf-page-canvas');
  const r = document.querySelector('.pdf-page-sheet').getBoundingClientRect();
  return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, transform: canvas ? getComputedStyle(canvas).transform : null };
});
console.log('single-mode', JSON.stringify(single));
await page.screenshot({ path: `${out}\\verify-single.png` });

// Turn the page and confirm canvas settles snapped after the animation.
await page.click('[data-testid="book-next"]');
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}\\verify-single-turning.png` });
await page.waitForTimeout(700);
const singleAfterTurn = await page.evaluate(() => {
  const canvas = document.querySelector('.pdf-page-sheet .pdf-page-canvas');
  const r = document.querySelector('.pdf-page-sheet').getBoundingClientRect();
  return { page: document.querySelector('[data-testid="page-input"]')?.value, rect: { x: r.x, y: r.y, w: r.width }, transform: canvas ? getComputedStyle(canvas).transform : null };
});
console.log('single-after-turn', JSON.stringify(singleAfterTurn));

// Back to continuous.
await page.click('[data-testid="mode-continuous"]');
await page.waitForTimeout(600);

// 6) Draw a freehand ink stroke and confirm the overlay renders above the canvas.
await page.click('[data-testid="toggle-annotate"]');
await page.waitForTimeout(300);
await page.click('[data-testid="tool-ink"]');
const sheet = page.locator('.pdf-page-sheet').first();
const box = await sheet.boundingBox();
const startX = box.x + box.width * 0.2;
const startY = box.y + box.height * 0.25;
await page.mouse.move(startX, startY);
await page.mouse.down();
for (let i = 1; i <= 20; i += 1) {
  await page.mouse.move(startX + i * 9, startY + Math.sin(i / 3) * 30);
}
await page.mouse.up();
await page.waitForTimeout(400);
const inkCount = await page.evaluate(() => document.querySelectorAll('.annotation-ink, [data-annotation-kind="ink"], path').length);
console.log('annotation-ish elements after drawing:', inkCount);
await page.screenshot({ path: `${out}\\verify-annotated.png` });

// 7) Text selection still works: double-click a word in the text layer.
await page.click('[data-testid="toggle-annotate"]'); // leave annotate mode
await page.waitForTimeout(300);
const selected = await page.evaluate(() => {
  const textLayer = document.querySelector('.react-pdf__Page__textContent');
  if (!textLayer) return 'no text layer';
  const sel = window.getSelection();
  const range = document.createRange();
  const span = [...textLayer.querySelectorAll('span')].find((s) => s.textContent.trim().length > 3);
  if (!span) return 'no spans';
  range.selectNodeContents(span);
  sel.removeAllRanges();
  sel.addRange(range);
  return sel.toString();
});
console.log('selected text:', JSON.stringify(selected));

// 8) Toggle sidebar — the page should re-snap after the workspace resizes.
await page.click('[data-testid="toggle-sidebar"]');
await page.waitForTimeout(500);
const sidebar = await page.evaluate(() => {
  const sheet = document.querySelector('.pdf-page-sheet');
  const canvas = sheet.querySelector('.pdf-page-canvas');
  const r = sheet.getBoundingClientRect();
  return { sheetX: r.x, transform: canvas ? getComputedStyle(canvas).transform : null };
});
console.log('sidebar open', JSON.stringify(sidebar));
await page.screenshot({ path: `${out}\\verify-sidebar.png` });

// 9) Scroll container scrolls pages; canvas stays snapped (no transform change expected).
await page.evaluate(() => {
  const scroller = document.querySelector('.continuous-view');
  scroller.scrollTop = 120;
});
await page.waitForTimeout(300);
const scrolled = await page.evaluate(() => {
  const canvas = document.querySelector('.pdf-page-canvas');
  return getComputedStyle(canvas).transform;
});
console.log('transform after scroll', scrolled);

console.log('\nconsole/page errors:', errors.length ? errors : 'none');
await browser.close();
