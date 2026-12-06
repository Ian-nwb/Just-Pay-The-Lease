/**
 * Short, readable reference for a database id, e.g. "#A3DFC3".
 * Ids that are already human-readable (like "TCK-102") are returned as-is.
 */
export function shortRef(id) {
  const value = String(id || '');
  if (!value) return '';
  if (!/^[a-f0-9]{24}$/i.test(value)) return value;
  return `#${value.slice(-6).toUpperCase()}`;
}

/** "in_progress" → "In progress": readable labels for stored status values. */
export function humanize(value) {
  const text = String(value || '').replace(/[_-]+/g, ' ').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}
