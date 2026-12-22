import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Check, CheckCircle2, Circle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { AuthBrandBar } from '../components/common/AuthBrandBar';
import { CountryCodeDropdown } from '../components/common/CountryCodeDropdown';
import { onlyPhoneDigits } from '../utils/numberSanitizers';
import { homeFor } from '../utils/roles';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputClass = 'mt-1.5 w-full rounded-xl border px-4 py-3 text-sm';
const PASSWORD_RULES = [
  ['At least 8 characters', (value) => value.length >= 8],
  ['Includes a number', (value) => /\d/.test(value)],
];

/** Every problem with the form, by field. Empty when it can be sent. */
function validate(fields) {
  const errors = {};
  const phoneDigits = fields.phone.replace(/\D/g, '');
  if (!fields.firstName.trim()) errors.firstName = 'Enter your first name.';
  if (!fields.lastName.trim()) errors.lastName = 'Enter your last name.';
  if (!EMAIL.test(fields.email.trim())) errors.email = 'Enter a valid email address.';
  if (fields.phone.trim() && (phoneDigits.length < 7 || phoneDigits.length > 15)) errors.phone = 'Enter a valid mobile number, or leave it blank.';
  if (!PASSWORD_RULES.every(([, passes]) => passes(fields.password))) errors.password = 'Use at least 8 characters, including a number.';
  if (!fields.confirmPassword) errors.confirmPassword = 'Enter your password again.';
  else if (fields.confirmPassword !== fields.password) errors.confirmPassword = 'Passwords don’t match.';
  if (!fields.agreed) errors.agreed = 'Agree to the Terms and Privacy Policy to continue.';
  return errors;
}

const ErrorText = ({ id, children }) => (children ? <span id={id} role="alert" className="mt-1 block text-xs font-normal text-danger-ink">{children}</span> : null);

function PasswordField({ id, label, value, onChange, onBlur, error, disabled }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink-strong">{label}</label>
      <div className="relative">
        <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={onChange} onBlur={onBlur} disabled={disabled} autoComplete="new-password" required aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className={`${inputClass} pr-11`} />
        <button type="button" onClick={() => setVisible((v) => !v)} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} className="absolute right-2 top-[calc(50%+3px)] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink-strong">
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </div>
  );
}

/**
 * Self sign-up. Everyone starts as a renter (book stays, rent homes, parking and land, message
 * hosts). Residents are linked to a lease by their landlord; listing a property is
 * "List your property"; companies are invited by a landowner.
 */
export const SignUpPage = ({ onNavigate = () => {} }) => {
  const { theme, toggleTheme } = useTheme();
  const { login } = useAuth();
  const [fields, setFields] = useState({ firstName: '', middleName: '', lastName: '', email: '', dialCode: '+63', phone: '', password: '', confirmPassword: '', agreed: false });
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // A field shows its problem once the person has left it, or after they press Create account.
  const problems = validate(fields);
  const errorFor = (key) => serverErrors[key] || (touched[key] ? problems[key] : undefined);
  const update = (key, value) => {
    setFields((current) => ({ ...current, [key]: value }));
    setServerErrors({});
  };
  const touch = (key) => () => setTouched((current) => ({ ...current, [key]: true }));

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setServerErrors({});
    setTouched(Object.fromEntries(Object.keys(fields).map((key) => [key, true])));
    const firstProblem = Object.keys(fields).find((key) => problems[key]);
    if (firstProblem) {
      document.getElementById(`signup-${firstProblem}`)?.focus();
      return;
    }
    setBusy(true);
    const localPhone = fields.phone.replace(/\D/g, '').replace(/^0+/, ''); // 0917… becomes +63 917…
    const payload = {
      firstName: fields.firstName.trim(),
      middleName: fields.middleName.trim(),
      lastName: fields.lastName.trim(),
      email: fields.email.trim(),
      phone: localPhone ? `${fields.dialCode} ${localPhone}` : '',
      password: fields.password,
    };
    try {
      await authApi.signupTenant(payload);
      const res = await login(payload.email, payload.password);
      onNavigate(homeFor(res?.user?.role || 'tenant'));
    } catch (error) {
      setServerErrors(error.status === 409 ? { email: 'That email already has an account. Sign in instead.' } : { form: error.message || 'Could not create your account.' });
      setBusy(false);
    }
  };

  const field = (key, label, props = {}) => (
    <div>
      <label htmlFor={`signup-${key}`} className="block text-sm font-medium text-ink-strong">{label}</label>
      <input id={`signup-${key}`} value={fields[key]} onChange={(event) => update(key, event.target.value)} onBlur={touch(key)} disabled={busy} aria-invalid={Boolean(errorFor(key))} aria-describedby={errorFor(key) ? `signup-${key}-error` : undefined} className={inputClass} {...props} />
      <ErrorText id={`signup-${key}-error`}>{errorFor(key)}</ErrorText>
    </div>
  );
  const optional = <span className="font-normal text-ink-muted">(optional)</span>;

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 dark:bg-surface-sunken dark:text-slate-100 md:flex-row">
      <div className="flex min-h-[260px] w-full flex-col justify-between border-b border-white/10 bg-[#2A3488] p-6 dark:border-line dark:bg-surface sm:p-10 md:sticky md:top-0 md:h-screen md:min-h-0 md:w-[45%] md:border-b-0 md:border-r md:p-12 lg:w-[42%]">
        <AuthBrandBar theme={theme} onToggleTheme={toggleTheme} onNavigate={onNavigate} />
        <div className="my-10 max-w-md space-y-5 md:my-auto">
          <h1 className="text-3xl font-semibold leading-[1.1] tracking-[-0.02em] text-white sm:text-4xl">One account for stays, rentals and more.</h1>
          <ul className="space-y-2.5 text-sm text-slate-300">
            {['Book condos and hotel rooms for a few nights', 'Find homes, parking spaces and land for rent', 'Message hosts and keep your bookmarks'].map((item) => (
              <li key={item} className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /><span>{item}</span></li>
            ))}
          </ul>
        </div>
        <a href="/" onClick={(event) => { event.preventDefault(); onNavigate('/'); }} className="text-sm font-medium text-white/85 underline-offset-4 hover:text-white hover:underline">← Back to home</a>
      </div>

      <div className="mx-auto my-auto flex w-full max-w-xl flex-1 flex-col justify-between p-6 sm:p-10 md:px-14 md:py-8 lg:px-16">
        <div>
          <div className="mb-6">
            <h2 className="title-page">Create your account</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">Free. You can list a property later from your account.</p>
          </div>
          {serverErrors.form && (
            <div role="alert" className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600">
              <AlertCircle className="h-5 w-5 shrink-0" />{serverErrors.form}
            </div>
          )}
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              {field('firstName', 'First name', { autoComplete: 'given-name', required: true, maxLength: 50 })}
              {field('middleName', <>Middle {optional}</>, { autoComplete: 'additional-name', maxLength: 50 })}
              {field('lastName', 'Last name', { autoComplete: 'family-name', required: true, maxLength: 50 })}
            </div>
            {field('email', 'Email', { type: 'email', autoComplete: 'email', required: true })}
            <div>
              <label htmlFor="signup-phone" className="block text-sm font-medium text-ink-strong">Mobile number {optional}</label>
              <div className="mt-1.5 flex gap-2">
                <CountryCodeDropdown id="signup-dialCode" value={fields.dialCode} onChange={(code) => update('dialCode', code)} disabled={busy} error={Boolean(errorFor('phone'))} />
                <input id="signup-phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder="917 123 4567" value={fields.phone} onChange={(event) => update('phone', onlyPhoneDigits(event.target.value))} onBlur={touch('phone')} disabled={busy} aria-invalid={Boolean(errorFor('phone'))} aria-describedby={errorFor('phone') ? 'signup-phone-error' : undefined} className="min-w-0 flex-1 rounded-xl border px-4 py-3 text-sm" />
              </div>
              <ErrorText id="signup-phone-error">{errorFor('phone')}</ErrorText>
            </div>
            <div>
              <div className="grid gap-4 sm:grid-cols-2">
                <PasswordField id="signup-password" label="Password" value={fields.password} onChange={(event) => update('password', event.target.value)} onBlur={touch('password')} error={errorFor('password')} disabled={busy} />
                <PasswordField id="signup-confirmPassword" label="Confirm password" value={fields.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} onBlur={touch('confirmPassword')} error={errorFor('confirmPassword')} disabled={busy} />
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {PASSWORD_RULES.map(([label, passes]) => {
                  const met = passes(fields.password);
                  return (
                    <li key={label} className={`flex items-center gap-1.5 ${met ? 'text-success-ink' : 'text-ink-muted'}`}>
                      {met ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Circle className="h-3 w-3" aria-hidden="true" />}
                      {label}<span className="sr-only">{met ? ' (done)' : ' (not yet)'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <div className="flex items-start gap-2.5">
                <input id="signup-agreed" type="checkbox" checked={fields.agreed} onChange={(event) => update('agreed', event.target.checked)} disabled={busy} required aria-invalid={Boolean(errorFor('agreed'))} aria-describedby={errorFor('agreed') ? 'signup-agreed-error' : undefined} className="checkbox mt-0.5 shrink-0" />
                <label htmlFor="signup-agreed" className="text-sm text-ink">
                  I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline">Terms of Service</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacy Policy</a>.
                </label>
              </div>
              <ErrorText id="signup-agreed-error">{errorFor('agreed')}</ErrorText>
            </div>
            <button type="submit" disabled={busy} className="btn btn-primary mt-2 w-full py-3.5">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating your account…</> : <>Create account <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>
        </div>
        <div className="mt-6 space-y-1.5 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
          <div>Already have an account? <button type="button" onClick={() => onNavigate('/login')} className="btn-link">Sign in</button></div>
          <div>Want to list a property? <button type="button" onClick={() => onNavigate('/register')} className="btn-link">List your property</button></div>
        </div>
      </div>
    </div>
  );
};
