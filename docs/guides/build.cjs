/* Builds the user guide PDFs from text/*.md and images/*.jpg.
 * Usage: node docs/guides/build.cjs   (optional: EXE, the path to a Chromium binary)
 *
 * The text format: "# Section", "## Task", "1. step", "- point", "! note", **button name**.
 * " @key" at the end of a line shows images/<guide>-<key>.jpg after it. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const outputFor = (name) => path.join(ROOT, 'apps', name === 'superadmin' ? 'superadmin' : 'client', 'public/guides', `${name}.pdf`);
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (text) => escape(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const STYLE = `
  @page { size: A4; margin: 18mm 18mm 20mm; }
  body { font: 10.5pt/1.5 'IBM Plex Sans', 'Noto Sans', 'DejaVu Sans', sans-serif; color: #1f2937; margin: 0; }
  header { border-bottom: 2px solid #047857; padding-bottom: 6mm; margin-bottom: 6mm; }
  header p { margin: 0; } .brand { font-weight: 700; color: #047857; }
  h1 { font-size: 26pt; line-height: 1.15; margin: 3mm 0 2mm; color: #0f172a; }
  .intro { font-size: 12pt; } .for { color: #4b5563; margin-top: 1.5mm !important; }
  .contents { columns: 2; column-gap: 10mm; list-style: none; padding: 0; margin: 2mm 0 0; } .contents a { color: #047857; text-decoration: none; }
  h2 { font-size: 16pt; line-height: 1.25; color: #0f172a; margin: 10mm 0 2mm; break-after: avoid; }
  h3 { font-size: 11.5pt; color: #0f172a; margin: 5mm 0 1mm; break-after: avoid; }
  p { margin: 0 0 2mm; } ol, ul { margin: 1mm 0 2mm; padding-left: 6mm; } li { margin-bottom: 1mm; break-inside: avoid; }
  ol li::marker { font-weight: 600; color: #047857; }
  .note { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 2mm 3mm; margin: 3mm 0; break-inside: avoid; }
  img { display: block; width: 122mm; margin: 3mm 0 4mm; border: 1px solid #d1d5db; border-radius: 4px; break-inside: avoid; }`;

const toHtml = (name) => {
  const lines = fs.readFileSync(path.join(__dirname, 'text', `${name}.md`), 'utf8').split('\n');
  const meta = {};
  while (lines[0] && !lines[0].startsWith('#')) { const [, key, value] = lines.shift().match(/^(\w+): (.*)$/) || []; if (key) meta[key] = value; if (!lines[0]) lines.shift(); }
  const sections = []; let list = ''; let html = ''; let section = '';
  const close = () => { if (list) html += `</${list}>`; list = ''; };
  for (const raw of lines) {
    const [, line, key] = raw.match(/^(.*?)(?: @(\w+))?$/);
    let picture = '';
    if (key) {
      const bytes = fs.readFileSync(path.join(__dirname, 'images', `${name}-${key}.jpg`)).toString('base64');
      picture = `<img alt="Screen: ${escape(line.replace(/^\S+ /, '').replace(/\*\*/g, ''))}" src="data:image/jpeg;base64,${bytes}">`;
    }
    const item = line.match(/^(1\.|-) (.*)/);
    if (item) {
      const wanted = item[1] === '-' ? 'ul' : 'ol';
      if (list !== wanted) { close(); html += `<${wanted}>`; list = wanted; }
      html += `<li>${inline(item[2])}${picture}</li>`;
      continue;
    }
    close();
    if (line.startsWith('## ')) html += `<h3>${inline(line.slice(3))}</h3>${picture}`;
    else if (line.startsWith('# ')) { section = line.slice(2); sections.push(section); html += `<h2 id="s${sections.length}">${inline(section)}</h2>${picture}`; }
    else if (line.startsWith('! ')) html += `<p class="note">${inline(line.slice(2))}</p>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  close();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(meta.title)} | JPTL</title><style>${STYLE}</style></head><body>
    <header><p class="brand">JPTL</p><h1>${inline(meta.title)}</h1><p class="intro">${inline(meta.intro)}</p><p class="for">For: ${inline(meta.for)}</p></header>
    <h3>In this guide</h3><ul class="contents">${sections.map((title, i) => `<li><a href="#s${i + 1}">${inline(title)}</a></li>`).join('')}</ul>${html}</body></html>`;
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE || undefined });
  await Promise.all(fs.readdirSync(path.join(__dirname, 'text')).filter((file) => file.endsWith('.md')).map(async (file) => {
    const name = path.basename(file, '.md');
    const page = await browser.newPage();
    await page.setContent(toHtml(name), { waitUntil: 'load' });
    fs.mkdirSync(path.dirname(outputFor(name)), { recursive: true });
    await page.pdf({
      path: outputFor(name), preferCSSPageSize: true, printBackground: true, tagged: true, outline: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;margin:0 18mm;font:8pt sans-serif;color:#6b7280;display:flex;justify-content:space-between"><span class="title"></span><span class="pageNumber"></span></div>',
    });
    console.log(`${name}.pdf`, `${Math.round(fs.statSync(outputFor(name)).size / 1024)} KB`);
  }));
  await browser.close();
})();
