import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFName, PDFString, StandardFonts, degrees, rgb } from 'pdf-lib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const fixtures = join(root, 'tests', 'fixtures');

const ink = rgb(0.09, 0.13, 0.19);
const muted = rgb(0.35, 0.4, 0.47);
const blue = rgb(0.17, 0.39, 0.67);
const paleBlue = rgb(0.92, 0.955, 1);
const rule = rgb(0.84, 0.87, 0.9);
const warm = rgb(0.91, 0.42, 0.22);
const green = rgb(0.14, 0.48, 0.35);
const white = rgb(1, 1, 1);

function wrap(text, font, size, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function addWrappedText(page, text, options) {
  const {
    x,
    y,
    font,
    size = 11,
    color = ink,
    maxWidth = 460,
    lineHeight = 16,
  } = options;
  const lines = wrap(text, font, size, maxWidth);
  lines.forEach((line, index) => {
    page.drawText(line, {
      x,
      y: y - index * lineHeight,
      size,
      font,
      color,
    });
  });
  return y - lines.length * lineHeight;
}

function addInternalLink(pdfDoc, page, targetPage, rect, label, font, size = 12) {
  page.drawRectangle({
    x: rect[0],
    y: rect[1],
    width: rect[2] - rect[0],
    height: rect[3] - rect[1],
    color: paleBlue,
    borderColor: blue,
    borderWidth: 0.8,
  });
  page.drawText(label, {
    x: rect[0] + 10,
    y: rect[1] + 7,
    size,
    font,
    color: blue,
  });
  const annotation = pdfDoc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rect,
    Border: [0, 0, 0],
    A: pdfDoc.context.obj({
      Type: 'Action',
      S: 'GoTo',
      D: [targetPage.ref, PDFName.of('Fit')],
    }),
  });
  page.node.addAnnot(pdfDoc.context.register(annotation));
}

function addExternalLink(pdfDoc, page, rect, url, label, font, size = 11) {
  page.drawText(label, {
    x: rect[0],
    y: rect[1] + 5,
    size,
    font,
    color: blue,
  });
  const annotation = pdfDoc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: [rect[0] - 2, rect[1], rect[2] + 2, rect[3]],
    Border: [0, 0, 0],
    A: pdfDoc.context.obj({
      Type: 'Action',
      S: 'URI',
      URI: PDFString.of(url),
    }),
  });
  page.node.addAnnot(pdfDoc.context.register(annotation));
}

function drawChrome(page, font, bold, pageNumber, totalPages, title) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: height - 74, width, height: 74, color: rgb(0.12, 0.16, 0.22) });
  page.drawText(title, { x: 48, y: height - 46, size: 10, font: bold, color: white });
  page.drawText(`${String(pageNumber).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`, {
    x: width - 88,
    y: height - 46,
    size: 10,
    font,
    color: rgb(0.72, 0.78, 0.86),
  });
  page.drawLine({
    start: { x: 48, y: 46 },
    end: { x: width - 48, y: 46 },
    thickness: 0.6,
    color: rule,
  });
  page.drawText('LOCAL PDF READER  /  SAMPLE DOCUMENT', {
    x: 48,
    y: 28,
    size: 7.5,
    font: bold,
    color: muted,
  });
}

async function makeReaderDemo() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Field Notes - PDF Reader Demo');
  pdf.setAuthor('Open PDF Reader');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const chapterTitles = [
    'A workspace for thinking on paper',
    'Mark the sentence that matters',
    'Sketch the idea in the margin',
    'Link across a long document',
    'Review a two-page spread',
    'Rotate a landscape exhibit',
    'Bring the pages with you',
    'A small field guide',
  ];
  const chapterBlurbs = [
    'Read at your own pace, then add a highlight over the lines you want to revisit. The original words stay underneath, selectable and unchanged.',
    'A narrow pen stroke is useful for circling a phrase. A wide, translucent highlighter is better for carrying a whole sentence through the page.',
    'Use the text tool to leave a short note. Type more than one line, then click outside the box or press Escape to finish.',
    'Internal links move to the destination page, or to the spread that contains it. Return to continuous scroll whenever you want the whole thread in view.',
    'Book mode fits the complete spread into the pane. Turn one spread at a time with the side buttons, the Page Down key, or a horizontal trackpad gesture.',
    'Pages can arrive with their own rotation and with different dimensions. The reader respects both, and added marks remain attached to the same point on the sheet.',
    'Download writes a real PDF with the original pages, vector annotations, embedded annotation text, and the selected page rotation. Printing uses that same output.',
    'This sample gives you eight pages to test navigation, zoom, rotation, annotation, export, and reopening. It is entirely local and safe to experiment with.',
  ];
  const allPages = [];

  for (let index = 0; index < 8; index += 1) {
    const page = pdf.addPage([612, 792]);
    allPages.push(page);
    const pageNumber = index + 1;
    drawChrome(page, regular, bold, pageNumber, 8, 'FIELD NOTES  /  PRODUCT DESIGN');
    const top = 690;
    page.drawText(`CHAPTER ${String(pageNumber).padStart(2, '0')}`, {
      x: 48,
      y: top,
      size: 9,
      font: bold,
      color: warm,
    });
    page.drawText(chapterTitles[index], {
      x: 48,
      y: top - 38,
      size: 27,
      font: bold,
      color: ink,
      maxWidth: 510,
      lineHeight: 32,
    });
    page.drawRectangle({
      x: 48,
      y: 566,
      width: 516,
      height: 3,
      color: index % 2 === 0 ? warm : green,
    });
    page.drawText(`UNIQUE-P${pageNumber}  /  ${chapterTitles[index].toUpperCase()}`, {
      x: 48,
      y: 544,
      size: 8,
      font: bold,
      color: muted,
    });
    let y = 512;
    y = addWrappedText(page, chapterBlurbs[index], {
      x: 48,
      y,
      font: regular,
      size: 13,
      maxWidth: 484,
      lineHeight: 21,
    });
    y -= 20;
    const body = [
      'Good reading tools recede when you are only reading. The page stays white, the controls stay close, and nothing competes with the text itself. When you need to mark something, the tools appear directly above the document.',
      'A PDF page is a small coordinate system of its own. Cropping, intrinsic rotation, zoom, and a reader selected rotation all change where a point appears without changing which point it is. This sample document is here to make that behavior visible.',
      'Try opening the thumbnail sidebar, jumping to the final chapter, and then returning to page one. Switch between continuous scroll, single page book mode, and the two page spread. The current page should follow you each time.',
    ];
    for (const paragraph of body) {
      y = addWrappedText(page, paragraph, {
        x: 48,
        y,
        font: regular,
        size: 10.8,
        color: rgb(0.24, 0.28, 0.34),
        maxWidth: 484,
        lineHeight: 16.5,
      });
      y -= 13;
    }

    if (pageNumber === 1) {
      addExternalLink(pdf, page, [252, 236, 400, 253], 'https://example.com/', 'Visit example.com', regular, 11.5);
      page.drawText('The blue button is a real PDF link annotation.', {
        x: 48,
        y: 204,
        size: 9.5,
        font: italic,
        color: muted,
      });
    }

    if (pageNumber === 4) {
      page.drawRectangle({
        x: 48,
        y: 96,
        width: 516,
        height: 90,
        color: rgb(0.975, 0.96, 0.92),
        borderColor: rgb(0.88, 0.82, 0.7),
        borderWidth: 0.8,
      });
      page.drawText('ANNOTATION PLAYGROUND', {
        x: 64,
        y: 158,
        size: 9,
        font: bold,
        color: warm,
      });
      page.drawText('Draw here. Rotate the page. Zoom in. The ink should stay put.', {
        x: 64,
        y: 130,
        size: 12,
        font: regular,
        color: ink,
      });
    }

    if (pageNumber === 8) {
      page.drawRectangle({ x: 48, y: 120, width: 516, height: 72, color: rgb(0.93, 0.97, 0.95) });
      page.drawText('The end - now try downloading this document.', {
        x: 64,
        y: 150,
        size: 13,
        font: bold,
        color: green,
      });
    }
  }

  addInternalLink(pdf, allPages[0], allPages[3], [48, 233, 216, 267], 'Jump to page 4', bold, 11.5);
  return pdf.save();
}

async function makeOddMixedRotated() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Odd pages, mixed sizes, existing rotation');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const specs = [
    { width: 612, height: 792, rotation: 0, color: rgb(0.2, 0.42, 0.68) },
    { width: 792, height: 612, rotation: 0, color: rgb(0.16, 0.5, 0.38) },
    { width: 420, height: 640, rotation: 0, color: warm },
    { width: 612, height: 792, rotation: 90, color: rgb(0.38, 0.3, 0.68) },
    { width: 520, height: 520, rotation: 270, color: rgb(0.65, 0.3, 0.36) },
  ];

  specs.forEach((spec, index) => {
    const page = pdf.addPage([spec.width, spec.height]);
    if (spec.rotation) page.setRotation(degrees(spec.rotation));
    const pageNumber = index + 1;
    page.drawRectangle({
      x: 0,
      y: spec.height - 104,
      width: spec.width,
      height: 104,
      color: spec.color,
    });
    page.drawText(`MIXED PAGE ${pageNumber}`, {
      x: 36,
      y: spec.height - 62,
      size: 27,
      font: bold,
      color: white,
    });
    page.drawText(
      `Base ${spec.width} x ${spec.height} pt  |  /Rotate ${spec.rotation}`,
      { x: 38, y: spec.height - 85, size: 11, font: regular, color: white },
    );
    page.drawText(`UNIQUE-MIXED-${pageNumber}`, {
      x: 38,
      y: spec.height - 144,
      size: 9,
      font: bold,
      color: muted,
    });
    const boxSize = Math.min(spec.width, spec.height) * 0.44;
    const boxX = spec.width / 2 - boxSize / 2;
    const boxY = spec.height / 2 - boxSize / 2 - 24;
    page.drawRectangle({
      x: boxX,
      y: boxY,
      width: boxSize,
      height: boxSize,
      color: paleBlue,
      borderColor: spec.color,
      borderWidth: 3,
    });
    page.drawText('TOP LEFT', {
      x: boxX + 14,
      y: boxY + boxSize - 26,
      size: 11,
      font: bold,
      color: spec.color,
    });
    page.drawText('BOTTOM RIGHT', {
      x: boxX + boxSize - 118,
      y: boxY + 16,
      size: 11,
      font: bold,
      color: spec.color,
    });
    page.drawText(String(pageNumber), {
      x: spec.width / 2 - 15,
      y: boxY + boxSize / 2 - 24,
      size: 48,
      font: bold,
      color: spec.color,
    });
    page.drawText('This page was authored with the size and rotation shown above.', {
      x: 36,
      y: 48,
      size: 10.5,
      font: regular,
      color: ink,
    });
  });

  addInternalLink(pdf, pdf.getPage(0), pdf.getPage(3), [38, 410, 210, 444], 'Open rotated page 4', bold, 11.5);
  return pdf.save();
}

async function makeLargeDocument() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Thirty page lazy loading sample');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const total = 30;
  for (let index = 0; index < total; index += 1) {
    const page = pdf.addPage([612, 792]);
    const pageNumber = index + 1;
    drawChrome(page, regular, bold, pageNumber, total, 'LONG DOCUMENT  /  LAZY RENDERING SAMPLE');
    page.drawText(`PAGE ${pageNumber}`, {
      x: 48,
      y: 672,
      size: 34,
      font: bold,
      color: index % 3 === 0 ? blue : ink,
    });
    page.drawText(`UNIQUE-LONG-${pageNumber}`, {
      x: 48,
      y: 642,
      size: 10,
      font: bold,
      color: muted,
    });
    let y = 600;
    for (let block = 0; block < 7; block += 1) {
      y = addWrappedText(
        page,
        `Block ${block + 1} on page ${pageNumber}. Smooth reading depends on preparing pages before they enter the viewport, then keeping scroll geometry stable while canvases and thumbnail previews arrive in the background.`,
        { x: 48, y, font: regular, size: 11.5, color: rgb(0.23, 0.27, 0.33), maxWidth: 490, lineHeight: 17.5 },
      );
      y -= 22;
    }
  }
  return pdf.save();
}

async function main() {
  await mkdir(fixtures, { recursive: true });
  const demo = await makeReaderDemo();
  const mixed = await makeOddMixedRotated();
  const large = await makeLargeDocument();
  await writeFile(join(fixtures, 'reader-demo.pdf'), demo);
  await writeFile(join(fixtures, 'odd-mixed-rotated.pdf'), mixed);
  await writeFile(join(fixtures, 'large-document.pdf'), large);
  await writeFile(join(fixtures, 'not-a-pdf.txt'), 'This is a plain text file, not a PDF.\n');
  await writeFile(
    join(fixtures, 'renamed-image.pdf'),
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]),
  );
  await writeFile(join(fixtures, 'empty.pdf'), new Uint8Array());
  await writeFile(
    join(fixtures, 'corrupt.pdf'),
    '%PDF-1.7\nThis file has a PDF signature but no valid cross-reference table or pages.\n',
  );
  console.log(`Fixtures written to ${fixtures}`);
  console.log(`reader-demo.pdf: ${demo.length} bytes`);
  console.log(`odd-mixed-rotated.pdf: ${mixed.length} bytes`);
  console.log(`large-document.pdf: ${large.length} bytes`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
