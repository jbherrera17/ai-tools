import { PDFDocument, fontkit, rgb } from './year-ahead-pdf-deps.mjs';
import { workPlanSections } from './year-ahead-core.mjs';
import { asset, brandPath } from './year-ahead-report.mjs';

const paper = { width: 612, height: 792, marginX: 61.2, marginY: 54 };
const contentWidth = paper.width - paper.marginX * 2;
const footer = 'Synergi Year Ahead · 90-day work plan';
const requiredColors = [
  'primary', 'secondary', 'accent', 'primary-tint', 'secondary-dark',
  'gray-200', 'gray-500', 'gray-700', 'gray-900', 'print-blue',
];

async function loadAssets() {
  const read = async name => (await asset(brandPath + name)).arrayBuffer();
  const [tokenSheet, logo, heading, body, labels] = await Promise.all([
    asset('/styles/living-book-brand.css').then(response => response.text()),
    read('synergi-logo.png'),
    read('Prompt-Bold.ttf'),
    read('Poppins-Regular.ttf'),
    read('Roboto-Variable.ttf'),
  ]);
  const tokens = new Map([...tokenSheet.matchAll(/--color-synergi-([\w-]+):\s*#([\da-f]{6});/gi)]
    .map(([, name, hex]) => [name, [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)]));
  const colors = Object.fromEntries(requiredColors.map(name => {
    const value = tokens.get(name);
    if (!value) throw new Error('Missing Synergi brand color: ' + name);
    return [name, rgb(...value)];
  }));
  return { logo, heading, body, labels, colors };
}

function wrapText(text, available, measure) {
  return text.split(/\r\n|\r|\n/).flatMap(paragraph => {
    const lines = [];
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? line + ' ' + word : word;
      if (measure(joined) <= available) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const { segment } of new Intl.Segmenter().segment(word)) {
        if (line && measure(line + segment) > available) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line);
    return lines;
  });
}

function gradient(page, y, colors) {
  const stops = [colors.primary, colors.secondary, colors.accent];
  const segmentWidth = contentWidth / 96;
  for (let segment = 0; segment < 96; segment++) {
    const start = stops[Math.floor(segment / 48)];
    const end = stops[Math.floor(segment / 48) + 1];
    const fraction = (segment % 48) / 47;
    const color = rgb(...['red', 'green', 'blue'].map(key => start[key] + (end[key] - start[key]) * fraction));
    page.drawRectangle({ x: paper.marginX + segmentWidth * segment, y, width: segmentWidth + 0.05, height: 3, color });
  }
}

export async function workPlanPdf(work, sample) {
  // Only the explicitly shareable work fields enter the PDF.
  const { annualOutcome, schedule, priorities } = workPlanSections(work);
  const assets = await loadAssets();
  const { colors } = assets;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(sample ? 'Maya’s sample · 90-day work plan' : 'Synergi Year Ahead · 90-day work plan');
  pdf.setCreator('Synergi Year Ahead');
  const [heading, body, labels, logo] = await Promise.all([
    // Keep Prompt’s full font. Fontkit subsetting drops some heading outlines in PDF viewers.
    pdf.embedFont(assets.heading),
    pdf.embedFont(assets.body),
    pdf.embedFont(assets.labels),
    pdf.embedPng(assets.logo),
  ]);

  const bodyChars = new Set(body.getCharacterSet());
  const needsFallback = text => Array.from(text).some(character => !bodyChars.has(character.codePointAt(0)));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const bodySize = 10;
  const lineHeight = 14;
  const measureBody = text => {
    if (!needsFallback(text)) return body.widthOfTextAtSize(text, bodySize);
    context.font = `${bodySize}px sans-serif`;
    return context.measureText(text).width;
  };
  let page;
  let y;
  function addPage() {
    page = pdf.addPage([paper.width, paper.height]);
    y = paper.height - paper.marginY;
    gradient(page, y, colors);
    y -= 17;
  }

  function ensureSpace(height) {
    if (y - height < paper.marginY) addPage();
  }

  function write(text, font, size, color, x = paper.marginX) {
    page.drawText(text, { x, y, font, size, color });
  }

  async function writeBody(text, x) {
    if (!needsFallback(text)) {
      write(text, body, bodySize, colors['gray-700'], x);
    } else {
      // Use the browser’s system fonts for glyphs outside Poppins.
      const scale = 3;
      const width = Math.ceil(measureBody(text)) + 4;
      const height = 17;
      canvas.width = width * scale;
      canvas.height = height * scale;
      context.scale(scale, scale);
      context.font = `${bodySize}px sans-serif`;
      context.fillStyle = 'rgb(' + ['red', 'green', 'blue'].map(key => Math.round(colors['gray-700'][key] * 255)).join(',') + ')';
      context.fillText(text, 1, 12);
      const image = await pdf.embedPng(canvas.toDataURL('image/png'));
      page.drawImage(image, { x: x - 1, y: y - 5, width, height });
    }
    y -= lineHeight;
  }

  async function field(label, value, { tint = false, keepWithHeading = false } = {}) {
    const inset = tint ? 11 : 0;
    const x = paper.marginX + inset;
    const lines = wrapText(value, contentWidth - inset * 2 - 3, measureBody);
    const height = 23 + lines.length * lineHeight;
    if (!keepWithHeading) ensureSpace(height);
    if (tint) {
      page.drawRectangle({ x: paper.marginX, y: y - height + 5, width: contentWidth, height, color: colors['primary-tint'] });
      page.drawRectangle({ x: paper.marginX, y: y - height + 5, width: 3, height, color: colors.primary });
    } else {
      page.drawLine({ start: { x, y: y + 6 }, end: { x: x + contentWidth, y: y + 6 }, color: colors['gray-200'], thickness: 0.5 });
    }
    y -= tint ? 8 : 4;
    write(label.toUpperCase(), labels, 8, colors['print-blue'], x);
    y -= 14;
    for (const line of lines) await writeBody(line, x);
    y -= 8;
  }

  addPage();
  page.drawImage(logo, { x: paper.marginX, y: y - 36, width: 144, height: 36 });
  y -= 53;
  write(sample ? 'SYNERGI YEAR AHEAD · SAMPLE · MAYA’S BOOKKEEPING FIRM' : 'SYNERGI YEAR AHEAD',
    labels, 8, colors['secondary-dark']);
  y -= 36;
  write('90-day work plan', heading, 30, colors['gray-900']);
  y -= 25;
  if (annualOutcome) {
    await field('Year-end work outcome', annualOutcome, { tint: true });
    y -= 12;
  }
  for (const [label, value] of schedule) await field(label, value);
  for (const [index, fields] of priorities.entries()) {
    y -= 8;
    const firstFieldHeight = 26 + wrapText(fields[0][1], contentWidth - 3, measureBody).length * lineHeight;
    ensureSpace(25 + firstFieldHeight);
    write('Priority ' + (index + 1), heading, 13, colors['gray-900']);
    y -= 20;
    for (const [index, [label, value]] of fields.entries()) {
      await field(label, value, { keepWithHeading: index === 0 });
    }
  }
  const pages = pdf.getPages();
  for (const [index, page] of pages.entries()) {
    const count = `${index + 1} / ${pages.length}`;
    page.drawText(footer, { x: paper.marginX, y: 32, size: 7, font: body, color: colors['gray-500'] });
    page.drawText(count, { x: paper.width - paper.marginX - body.widthOfTextAtSize(count, 7), y: 32, size: 7, font: body, color: colors['gray-500'] });
  }
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
