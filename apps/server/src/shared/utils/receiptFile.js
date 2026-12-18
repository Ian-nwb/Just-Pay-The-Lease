/** Check a receipt by its first bytes, not its name: PNG, JPG, WebP or PDF. */
export function isReceiptFile(file) {
  const b = file?.buffer;
  if (!b) return false;
  const png = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  const pdf = b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-';
  return png || jpeg || webp || pdf;
}
