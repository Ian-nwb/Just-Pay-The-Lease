import React, { useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { AuthBrandBar } from '../components/common/AuthBrandBar';
import { homeFor } from '../utils/roles';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputClass = 'mt-1.5 w-full rounded-xl border px-4 py-3 text-sm';

/**
 * Self sign-up. Everyone starts as a renter (book stays, rent homes, parking and land, message
 * hosts). Residents are linked to a lease by their landlord; listing a property is
 * "List your property"; companies are invited by a landowner.
 */
export const SignUpPage = ({ onNavigate = () => {} }) => {
  const { theme, toggleTheme } = useTheme();
  const { login } = useAuth();
  const [fields, setFields] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setFields((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!fields.firstName.trim()) next.firstName = 'Enter your first name.';
    if (!fields.lastName.trim()) next.lastName = 'Enter your last name.';
    if (!EMAIL.test(fields.email.trim())) next.email = 'Enter a valid email address.';
    if (fields.password.length < 8 || !/\d/.test(fields.password)) next.password = 'Use at least 8 characters, including a number.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const payload = { ...fields, firstName: fields.firstName.trim(), lastName: fields.lastName.trim(), email: fields.email.trim(), phone: fields.phone.trim() };
    try {
      await authApi.signupTenant(payload);
      const res = await login(payload.email, payload.password);
      onNavigate(homeFor(res?.user?.role || 'tenant'));
    } catch (error) {
      setErrors({ form: error.status === 409 ? 'That email already has an account. Sign in instead.' : error.message || 'Could not create your account.' });
      setBusy(false);
    }
  };

  const field = (key, label, props = {}) => (
    <label className="block text-sm font-medium text-ink-strong">
      {label}
      <input value={fields[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} className={inputClass} {...props} />
      {errors[key] && <span role="alert" className="mt-1 block text-xs font-normal text-danger-ink">{errors[key]}</span>}
    </label>
  );

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 dark:bg-surface-sunken dark:text-slate-100 md:flex-row">
      <div className="flex min-h-[260px] w-full flex-col justify-between border-b border-white/10 bg-[#2A3488] p-6 dark:border-line dark:bg-surface sm:p-10 md:min-h-screen md:w-[45%] md:border-b-0 md:border-r md:p-12 lg:w-[42%]">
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

      <div className="mx-auto my-auto flex w-full max-w-xl flex-1 flex-col justify-between p-6 sm:p-10 md:p-14 lg:p-16">
        <div>
          <div className="mb-8">
            <h2 className="title-page">Create your account</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">Free. You can list a property later from your account.</p>
          </div>
          {errors.form && (
            <div role="alert" className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600">
              <AlertCircle className="h-5 w-5 shrink-0" />{errors.form}
            </div>
          )}
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {field('firstName', 'First name', { autoComplete: 'given-name' })}
              {field('lastName', 'Last name', { autoComplete: 'family-name' })}
            </div>
            {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
            {field('phone', 'Mobile number (optional)', { type: 'tel', autoComplete: 'tel', placeholder: '0917 123 4567' })}
            <label className="block text-sm font-medium text-ink-strong">
              Password
              <span className="relative block">
                <input type={showPassword ? 'text' : 'password'} value={fields.password} onChange={set('password')} autoComplete="new-password" aria-invalid={Boolean(errors.password)} className={`${inputClass} pr-11`} />
                <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-2 top-[calc(50%+3px)] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink-strong">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
              {errors.password && <span role="alert" className="mt-1 block text-xs font-normal text-danger-ink">{errors.password}</span>}
            </label>
            <button type="submit" disabled={busy} className="btn btn-primary mt-2 w-full py-3.5">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating your account…</> : <>Create account <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>
        </div>
        <div className="mt-8 space-y-2 border-t border-slate-200/80 pt-6 text-center text-sm text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
          <div>Already have an account? <button type="button" onClick={() => onNavigate('/login')} className="btn-link">Sign in</button></div>
          <div>Want to list a property? <button type="button" onClick={() => onNavigate('/register')} className="btn-link">List your property</button></div>
        </div>
      </div>
    </div>
  );
};
