/*
 * Design tokens, mirrored from apps/client/src/theme.css. tailwind.config.js turns
 * these into CSS variables (bg-surface, text-ink, ...); import `useTokens` from
 * lib/theme where a native prop needs a raw colour (icons, tab bar, status bar).
 * CommonJS because Tailwind's config loads it in Node.
 */
const light = {
  app: '#F8FAFC', surface: '#FFFFFF', 'surface-sunken': '#F8FAFC', 'surface-hover': '#F1F5F9',
  line: '#E2E8F0', 'line-strong': '#CBD5E1',
  brand: '#0F172A', 'brand-ink': '#FFFFFF', cta: '#10B981', 'cta-fill': '#047857', 'cta-fill-press': '#065F46',
  'info-text': '#2563EB', 'tab-active': '#047857', focus: '#2563EB',
  ink: '#1E293B', 'ink-strong': '#0F172A', 'ink-soft': '#334155', 'ink-muted': '#64748B',
  'success-ink': '#15803D', 'success-bg': '#DCFCE7', 'success-line': '#BBF7D0',
  'warning-ink': '#B45309', 'warning-bg': '#FEF3C7', 'warning-line': '#FDE68A',
  danger: '#DC2626', 'danger-ink': '#B91C1C', 'danger-bg': '#FEE2E2', 'danger-line': '#FECACA',
  'info-ink': '#1D4ED8', 'info-bg': '#DBEAFE', 'info-line': '#BFDBFE',
};

const dark = {
  app: '#0B0E13', surface: '#12161D', 'surface-sunken': '#0E1117', 'surface-hover': '#1A1F28',
  line: '#232934', 'line-strong': '#323946',
  brand: '#E8EAEE', 'brand-ink': '#0B0E13', cta: '#10B981', 'cta-fill': '#047857', 'cta-fill-press': '#059669',
  'info-text': '#60A5FA', 'tab-active': '#34D399', focus: '#60A5FA',
  ink: '#E3E6EB', 'ink-strong': '#F6F7F9', 'ink-soft': '#C4C9D2', 'ink-muted': '#939BA8',
  'success-ink': '#4ADE80', 'success-bg': 'rgba(34, 197, 94, 0.14)', 'success-line': 'rgba(74, 222, 128, 0.32)',
  'warning-ink': '#FBBF24', 'warning-bg': 'rgba(245, 158, 11, 0.14)', 'warning-line': 'rgba(251, 191, 36, 0.32)',
  danger: '#DC2626', 'danger-ink': '#F87171', 'danger-bg': 'rgba(239, 68, 68, 0.14)', 'danger-line': 'rgba(248, 113, 113, 0.32)',
  'info-ink': '#93C5FD', 'info-bg': 'rgba(59, 130, 246, 0.16)', 'info-line': 'rgba(147, 197, 253, 0.3)',
};

module.exports = { light, dark };
