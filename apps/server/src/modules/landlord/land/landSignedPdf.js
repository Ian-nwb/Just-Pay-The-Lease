import { fetchSignatureImage, loadPdfLib } from '../../../shared/services/signedPdf.service.js';
import { LandError } from './landInput.js';

const PARTY = { owner: 'Landowner', company: 'Company' };
const when = (value) => `${new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'long', timeStyle: 'medium' })} (Manila time)`;

export async function openPdf(bytes) {
  const { PDFDocument } = await loadPdfLib();
  try {
    const pdf = await PDFDocument.load(bytes);
    if (!pdf.getPageCount()) throw new Error('No pages');
    return pdf;
  } catch {
    throw new LandError('This PDF is locked or damaged, so it can’t be signed here. Upload an unlocked copy.');
  }
}

/** The original pages, unchanged, followed by one page that shows who signed and when. */
export async function buildSignedPdf(bytes, document) {
  const pdf = await openPdf(bytes);
  const { StandardFonts, rgb } = await loadPdfLib();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const printable = new Set(regular.getCharacterSet());
  const page = pdf.addPage([595, 842]); // A4
  const write = (value, y, { font = regular, size = 10, x = 56 } = {}) => {
    let line = [...String(value)].map((char) => (printable.has(char.codePointAt(0)) ? char : '?')).join('');
    while (font.widthOfTextAtSize(line, size) > 539 - x) line = line.slice(0, -1);
    page.drawText(line, { x, y, size, font, color: rgb(0.1, 0.12, 0.16) });
  };

  write('Signatures', 770, { font: bold, size: 18 });
  write(`Document: ${document.name}`, 744);
  write(`SHA-256 of the original file: ${document.file.sha256}`, 728, { size: 8 });
  let top = 690;
  for (const signature of document.signatures) {
    write(PARTY[signature.party], top, { font: bold, size: 12 });
    const image = await fetchSignatureImage(signature.imagePublicId);
    if (!image) throw new LandError('A signature could not be loaded. Please try again later.', 502);
    const png = await pdf.embedPng(image);
    page.drawImage(png, { x: 56, y: top - 84, ...png.scaleToFit(220, 74) });
    page.drawLine({ start: { x: 56, y: top - 90 }, end: { x: 300, y: top - 90 }, thickness: 0.7 });
    write(signature.name, top - 106, { font: bold });
    write(signature.title, top - 120);
    write(`Signed in with ${signature.email}`, top - 134, { size: 9 });
    write(when(signature.signedAt), top - 147, { size: 9 });
    top -= 200;
  }
  write('Both people agreed to sign electronically in JPTL. This page is not a notarization.', 60, { size: 8 });
  return Buffer.from(await pdf.save());
}
