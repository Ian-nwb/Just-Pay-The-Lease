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
