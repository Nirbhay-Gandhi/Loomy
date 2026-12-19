import { chromium } from 'playwright-core';

const sample = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode\\sample-a4.pdf';
const out = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const consoleErrors = [];

async function openApp(dpr, width = 1516, height = 698) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`console: ${msg.text()}`);
  });
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await page.setInputFiles('[data-testid="file-input"]', sample);
  await page.waitForSelector('.pdf-page-sheet canvas', { timeout: 30000 });
  await page.waitForTimeout(600);
  return { context, page };
}

async function setZoom(page, percent) {
  const zoom = page.locator('[data-testid="zoom-input"]');
  await zoom.click({ clickCount: 3 });
  await zoom.fill(String(percent));
  await zoom.press('Enter');
  await page.waitForTimeout(1200);
}

async function pageInfo(page, label) {
  const info = await page.evaluate(() => {
    const sheet = document.querySelector('.pdf-page-sheet');
    const canvas = sheet?.querySelector('.pdf-page-canvas');
    const reactPage = sheet?.querySelector('.react-pdf__Page');
    const text = sheet?.querySelector('.react-pdf__Page__textContent');
    const sheetRect = sheet?.getBoundingClientRect();
    const canvasRect = canvas?.getBoundingClientRect();
    return {
      zoom: document.querySelector('[data-testid="zoom-input"]')?.value,
      dpr: window.devicePixelRatio,
      sheet: sheetRect ? { w: sheetRect.width, h: sheetRect.height, x: sheetRect.x, y: sheetRect.y } : null,
      canvas: canvas
        ? {
            attrW: canvas.width,
            attrH: canvas.height,
            rectW: canvasRect?.width,
            rectH: canvasRect?.height,
            transform: getComputedStyle(canvas).transform,
            positionX: canvasRect?.x,
            positionY: canvasRect?.y,
          }
        : null,
      pageRootStyle: reactPage ? reactPage.getAttribute('style') : null,
      textLayer: text ? { w: text.getBoundingClientRect().width, h: text.getBoundingClientRect().height } : null,
    };
  });
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(info, null, 2));
  return info;
}

// --- Scenario 1: DPR 1.25, zoom 100% ---
{
  const { context, page } = await openApp(1.25);
  await setZoom(page, 100);
  await pageInfo(page, 'app @100% dpr=1.25');
  await page.locator('.pdf-page-sheet').first().screenshot({ path: `${out}\\app-100-dpr125.png` });
  await setZoom(page, 125);
  await pageInfo(page, 'app @125% dpr=1.25');
  await page.locator('.pdf-page-sheet').first().screenshot({ path: `${out}\\app-125-dpr125.png` });
  await context.close();
}

// --- Scenario 2: DPR 1 ---
{
  const { context, page } = await openApp(1);
  await setZoom(page, 100);
  await pageInfo(page, 'app @100% dpr=1');
  await page.locator('.pdf-page-sheet').first().screenshot({ path: `${out}\\app-100-dpr1.png` });
  await context.close();
}

// --- Scenario 3: DPR 2 ---
{
  const { context, page } = await openApp(2);
  await setZoom(page, 100);
  await pageInfo(page, 'app @100% dpr=2');
  await context.close();
}

// --- Scenario 4: Chrome's built-in PDF viewer at 100% for comparison ---
{
  const context = await browser.newContext({
    viewport: { width: 1516, height: 698 },
    deviceScaleFactor: 1.25,
  });
  const page = await context.newPage();
  await page.goto(`file:///${sample.replace(/\\/g, '/')}#zoom=100&page=1`, {
    waitUntil: 'load',
    timeout: 30000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}\\chrome-viewer-100.png` });
  await context.close();
}

console.log('\nconsole/page errors:', consoleErrors.length ? consoleErrors : 'none');
await browser.close();
