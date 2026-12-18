/** One CSV cell. Text that a spreadsheet would run as a formula is kept as text. */
export function csvCell(value) {
  if (value == null) return '';
  let cell = value instanceof Date ? value.toISOString() : typeof value === 'object' && !value._bsontype ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(cell) && !/^[+-]?[\d\s().-]+$/.test(cell)) cell = `'${cell}`;
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export const csvRow = (values) => `${values.map(csvCell).join(',')}\n`;
