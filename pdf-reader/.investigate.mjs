import { chromium } from 'playwright-core';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';

// Build an A4 sample similar to the user's notes PDF.
const a4 = await PDFDocument.create();
const page = a4.addPage([595.28, 841.89]);
const font = await a4.embedFont(StandardFonts.TimesRoman);
const bold = await a4.embedFont(StandardFonts.TimesRomanBold);
const italic = await a4.embedFont(StandardFonts.TimesRomanItalic);
page.drawText('WEEK 1:', { x: 64, y: 760, size: 22, font: bold });
page.drawText('ARRAYS & BASIC HASHING', { x: 64, y: 725, size: 15, font: bold });
page.drawText('Key Topics:', { x: 64, y: 705, size: 13, font: italic });
const lines = [
  'Prefix Sum',
  'Two Pointer Technique',
  'Sliding Window',
  'HashMap-based Problems',
];
lines.forEach((line, i) => {
  page.drawText('•', { x: 74, y: 675 - i * 19, size: 11, font });
  page.drawText(line, { x: 96, y: 675 - i * 19, size: 11, font });
});
page.drawText('Must Solve Problems:', { x: 64, y: 585, size: 13, font: italic });
const links = [
  'Two Sum (LeetCode #1)',
  'Best Time to Buy and Sell Stock (LeetCode #121)',
  'Kadane\u2019s Algorithm (Maximum Subarray Sum) (LeetCode #53)',
  'Subarray Sum Equals K (LeetCode #560)',
  'Longest Consecutive Sequence (LeetCode #128)',
  'Product of Array Except Self (LeetCode #238)',
];
links.forEach((line, i) => {
  page.drawText('•', { x: 74, y: 555 - i * 19, size: 11, font });
  page.drawText(line, { x: 96, y: 555 - i * 19, size: 11, font, color: rgb(0.13, 0.3, 0.72) });
});
const a4Path = 'C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode\\sample-a4.pdf';
await writeFile(a4Path, await a4.save());

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

async function inspect(label, viewportCss, dpr, filePath) {
  const context = await browser.newContext({
    viewport: viewportCss,
    deviceScaleFactor: dpr,
  });
  const p = await context.newPage();
  await p.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' });
  await p.setInputFiles('[data-testid="file-input"]', filePath);
  await p.waitForSelector('.pdf-page-sheet canvas', { timeout: 30000 });
  await p.waitForTimeout(800);
  // Set zoom to 100%.
  const zoom = p.locator('[data-testid="zoom-input"]');
  await zoom.click();
  await zoom.fill('100');
  await zoom.press('Enter');
  await p.waitForTimeout(1200);

  const info = await p.evaluate(() => {
    const sheet = document.querySelector('.pdf-page-sheet');
    const canvas = sheet?.querySelector('canvas');
    const pageEl = sheet?.querySelector('.react-pdf__Page');
    const textLayer = sheet?.querySelector('.react-pdf__Page__textContent');
    if (!sheet || !canvas) return null;
    const sr = sheet.getBoundingClientRect();
    const cr = canvas.getBoundingClientRect();
    const cs = getComputedStyle(canvas);
    return {
      dpr: window.devicePixelRatio,
      zoomInput: (document.querySelector('[data-testid="zoom-input"]'))?.value,
      sheet: { x: sr.x, y: sr.y, w: sr.width, h: sr.height, dataW: sheet.getAttribute('style') },
      canvas: {
        attrW: canvas.width,
        attrH: canvas.height,
        styleW: canvas.style.width,
        styleH: canvas.style.height,
        cssW: cs.width,
        cssH: cs.height,
        rectW: cr.width,
        rectH: cr.height,
        rectX: cr.x,
        rectY: cr.y,
        physicalW: cr.width * window.devicePixelRatio,
        physicalH: cr.height * window.devicePixelRatio,
        offsetPhysicalX: cr.x * window.devicePixelRatio,
        offsetPhysicalY: cr.y * window.devicePixelRatio,
      },
      pageElStyle: pageEl?.getAttribute('style'),
      textLayerCount: textLayer?.querySelectorAll('span').length ?? 0,
    };
  });
  console.log(`\n=== ${label} (viewport ${viewportCss.width}x${viewportCss.height}, dpr ${dpr}) ===`);
  console.log(JSON.stringify(info, null, 2));
  await p.screenshot({
    path: `C:\\Users\\DELL-LAPTOP\\AppData\\Local\\Temp\\opencode\\shot-${label}.png`,
  });
  await context.close();
}

const a4PathForBrowser = a4Path;
await inspect('a4-dpr125', { width: 1516, height: 698 }, 1.25, a4PathForBrowser);
await inspect('letter-dpr125', { width: 1516, height: 698 }, 1.25, 'tests/fixtures/reader-demo.pdf');
await inspect('a4-dpr1', { width: 1900, height: 900 }, 1, a4PathForBrowser);
await browser.close();
