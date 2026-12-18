import { useState } from 'react';
import { ActivityIndicator, Pressable, Text as RNText, TextInput, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTokens } from '../lib/theme';

/* Native counterparts of the web's .title-*, .btn, .input, .card and .badge classes. */

const TEXT = {
  page: 'font-semibold text-2xl text-ink-strong',
  section: 'font-semibold text-lg text-ink-strong',
  card: 'font-semibold text-base text-ink-strong',
  body: 'font-sans text-[15px] leading-[22px] text-ink',
  label: 'font-medium text-sm text-ink-soft',
  muted: 'font-sans text-sm text-ink-muted',
};

export function Text({ variant = 'body', className = '', ...props }) {
  const heading = ['page', 'section', 'card'].includes(variant);
  // Each weight is its own font family, so only one family class may be present.
  const base = /\bfont-(medium|semibold)\b/.test(className) ? TEXT[variant].replace(/font-\w+/, '') : TEXT[variant];
  return <RNText accessibilityRole={heading ? 'header' : undefined} className={`${base} ${className}`} {...props} />;
}

const BUTTON = {
  primary: ['bg-cta-fill active:bg-cta-fill-press', 'text-white', () => '#FFFFFF'],
  brand: ['bg-brand active:opacity-80', 'text-brand-ink', (t) => t['brand-ink']],
  secondary: ['bg-surface border border-line-strong active:bg-surface-hover', 'text-ink', (t) => t.ink],
  ghost: ['active:bg-surface-hover', 'text-ink-muted', (t) => t['ink-muted']],
  danger: ['bg-danger-bg border border-danger-line active:opacity-80', 'text-danger-ink', (t) => t['danger-ink']],
};

export function Button({ title, variant = 'primary', icon: Icon, loading = false, disabled = false, className = '', ...props }) {
  const tokens = useTokens();
  const [box, label, color] = BUTTON[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      className={`min-h-[48px] flex-row items-center justify-center gap-2 rounded-control px-4 ${box} ${off ? 'opacity-50' : ''} ${className}`}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" color={color(tokens)} /> : Icon ? <Icon size={18} color={color(tokens)} /> : null}
      <RNText className={`font-medium text-base ${label}`}>{title}</RNText>
    </Pressable>
  );
}

export function Field({ label, error, secure = false, className = '', ref, ...props }) {
  const tokens = useTokens();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secure);
  const border = error ? 'border-danger' : focused ? 'border-focus' : 'border-line-strong';
  return (
    <View className="gap-1.5">
      <Text variant="label">{label}</Text>
      <View className={`flex-row items-center rounded-control border bg-surface ${border}`}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          secureTextEntry={hidden}
          placeholderTextColor={tokens['ink-muted']}
          selectionColor={tokens.focus}
          className={`min-h-[48px] flex-1 px-3.5 font-sans text-base text-ink ${className}`}
          {...props}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((v) => !v)}
            className="h-12 w-12 items-center justify-center"
          >
            {hidden ? <Eye size={20} color={tokens['ink-muted']} /> : <EyeOff size={20} color={tokens['ink-muted']} />}
          </Pressable>
        )}
      </View>
      {error ? <RNText accessibilityLiveRegion="polite" className="font-sans text-sm text-danger-ink">{error}</RNText> : null}
    </View>
  );
}

export function Card({ className = '', ...props }) {
  return <View className={`rounded-card border border-line bg-surface p-4 ${className}`} {...props} />;
}

const TONE = {
  success: ['bg-success-bg border-success-line', 'text-success-ink'],
  warning: ['bg-warning-bg border-warning-line', 'text-warning-ink'],
  danger: ['bg-danger-bg border-danger-line', 'text-danger-ink'],
  info: ['bg-info-bg border-info-line', 'text-info-ink'],
  neutral: ['bg-surface-hover border-line-strong', 'text-ink-soft'],
};

export function Badge({ tone = 'neutral', children }) {
  return (
    <View className={`self-start rounded-full border px-2.5 py-0.5 ${TONE[tone][0]}`}>
      <RNText className={`font-medium text-xs ${TONE[tone][1]}`}>{children}</RNText>
    </View>
  );
}

export function Notice({ tone = 'danger', title, children }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" className={`gap-0.5 rounded-control border p-3.5 ${TONE[tone][0]}`}>
      {title ? <RNText className={`font-semibold text-sm ${TONE[tone][1]}`}>{title}</RNText> : null}
      <RNText className={`font-sans text-sm ${TONE[tone][1]}`}>{children}</RNText>
    </View>
  );
}

/** Label/value line used inside cards. */
export function Row({ label, value }) {
  return (
    <View className="flex-row items-baseline justify-between gap-4">
      <Text variant="muted">{label}</Text>
      <Text selectable className="flex-1 text-right font-medium">{value}</Text>
    </View>
  );
}
