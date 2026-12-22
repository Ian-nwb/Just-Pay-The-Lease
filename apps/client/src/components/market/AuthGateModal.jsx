import React, { useState } from 'react';
import { Building2, Eye, EyeOff, Loader2, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../services/api';
import { FieldError, MarketModal, ModalHeader, Segmented } from './MarketUI';
import { ChoiceCard } from './MarketControls';

const HEADINGS = {
  bookmark: ['Sign in to save this', 'Keep posts and stays in your Bookmarks.'],
  vote: ['Sign in to vote', 'Help good listings rise in the feed.'],
  book: ['Sign in to request this stay', 'Your dates and guests are saved. We’ll send the request as soon as you’re in.'],
  message: ['Sign in to message the host', 'Conversations are private between you and the host.'],
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputClass = 'mt-1 w-full rounded-lg border px-3 py-2.5 text-sm';

function PasswordInput({ id, value, onChange, autoComplete, invalid }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} aria-invalid={invalid} className={`${inputClass} pr-11`} />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute right-1 top-[calc(50%+2px)] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink-strong">
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/**
 * Inline Sign in / Create account for guests on /market. The page stays where it is;
 * MarketPage replays the saved action (bookmark, vote, booking, message) once signed in.
 */
export function AuthGateModal({ action, initialMode = 'signin', onClose, onAuthenticated, onNavigate }) {
  const { login, completeTwoFactor } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [accountType, setAccountType] = useState('tenant');
  const [fields, setFields] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const bookingOnly = action?.type === 'book';
  const [title, subtitle] = HEADINGS[action?.type] || ['Sign in to JPTL Market', 'Save listings, vote, message hosts and request stays.'];

  const set = (field) => (event) => setFields((current) => ({ ...current, [field]: event.target.value }));

  const finish = (res) => {
    if (res?.twoFactorRequired) {
      setChallenge({ token: res.challengeToken, method: res.method || 'totp' });
      setBusy(false);
      return;
    }
    onAuthenticated(res?.user);
  };

  const signIn = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!EMAIL.test(fields.email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (!fields.password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      finish(await login(fields.email.trim(), fields.password));
    } catch (error) {
      setErrors({ form: error.message || 'Invalid email or password.' });
      setBusy(false);
    }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      onAuthenticated((await completeTwoFactor(challenge.token, code.trim(), fields.email.trim()))?.user);
    } catch (error) {
      setErrors({ form: error.message || 'That code is not valid.' });
      setBusy(false);
    }
  };

  const signUp = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!fields.firstName.trim()) nextErrors.firstName = 'Enter your first name.';
    if (!fields.lastName.trim()) nextErrors.lastName = 'Enter your last name.';
    if (!EMAIL.test(fields.email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (fields.password.length < 8 || !/\d/.test(fields.password)) nextErrors.password = 'Use at least 8 characters, including a number.';
    if (!fields.confirmPassword) nextErrors.confirmPassword = 'Enter your password again.';
    else if (fields.confirmPassword !== fields.password) nextErrors.confirmPassword = 'Passwords don’t match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    const payload = {
      firstName: fields.firstName.trim(),
      lastName: fields.lastName.trim(),
      email: fields.email.trim(),
      phone: fields.phone.trim(),
      password: fields.password,
    };
    try {
      if (accountType === 'landlord') await authApi.signup(payload);
      else await authApi.signupTenant(payload);
      finish(await login(payload.email, payload.password));
    } catch (error) {
      setErrors({ form: error.status === 409 ? 'That email already has an account. Sign in instead.' : error.message || 'Could not create your account.' });
      setBusy(false);
    }
  };

  return (
    <MarketModal open onClose={busy ? undefined : onClose} labelledBy="auth-gate-title" size="sm">
      <ModalHeader id="auth-gate-title" title={title} subtitle={subtitle} onClose={busy ? undefined : onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {challenge ? (
          <form onSubmit={verifyCode} className="space-y-4" noValidate>
            <p className="text-sm text-ink">
              {challenge.method === 'email' ? `Enter the 6-digit code we emailed to ${fields.email.trim()}.` : 'Enter the 6-digit code from your authenticator app.'} A recovery code also works.
            </p>
            <input
              autoFocus
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={11}
              aria-label="Verification code"
              className={`${inputClass} text-center font-code text-lg tracking-[0.3em]`}
              placeholder="123456"
            />
            <FieldError>{errors.form}</FieldError>
            <button type="submit" disabled={busy || !code.trim()} className="btn btn-brand w-full">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify and continue'}</button>
            <button type="button" onClick={() => { setChallenge(null); setCode(''); setErrors({}); }} className="w-full text-center text-sm text-ink-muted underline">Use a different account</button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-center">
              <Segmented label="Sign in or create an account" size="md" value={mode} onChange={(next) => { setMode(next); setErrors({}); }} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]} />
            </div>

            {mode === 'signin' ? (
              <form onSubmit={signIn} className="space-y-3.5" noValidate>
                <div>
                  <label className="text-sm font-medium text-ink-strong" htmlFor="gate-email">Email</label>
                  <input id="gate-email" type="email" autoComplete="email" value={fields.email} onChange={set('email')} aria-invalid={Boolean(errors.email)} className={inputClass} />
                  <FieldError>{errors.email}</FieldError>
                </div>
                <div>
                  <div className="flex items-baseline justify-between">
                    <label className="text-sm font-medium text-ink-strong" htmlFor="gate-password">Password</label>
                    <button type="button" onClick={() => onNavigate('/forgot-password')} className="text-xs text-info-text hover:underline">Forgot password?</button>
                  </div>
                  <PasswordInput id="gate-password" value={fields.password} onChange={set('password')} autoComplete="current-password" invalid={Boolean(errors.password)} />
                  <FieldError>{errors.password}</FieldError>
                </div>
                {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{errors.form}</p>}
                <button type="submit" disabled={busy} className="btn btn-brand w-full py-2.5">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : 'Sign in'}</button>
                <p className="text-center text-xs text-ink-muted">Residents, landlords and hosts all sign in here.</p>
              </form>
            ) : (
              <form onSubmit={signUp} className="space-y-3.5" noValidate>
                <fieldset>
                  <legend className="text-sm font-medium text-ink-strong">I want to</legend>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                    {[
                      ['tenant', 'Find a place', 'Book stays, save and message hosts', Search],
                      ['landlord', 'List property', 'Post rentals and Quick Stays', Building2],
                    ].map(([value, label, hint, Icon]) => (
                      <ChoiceCard key={value} name="account-type" value={value} checked={accountType === value} disabled={bookingOnly && value === 'landlord'} onChange={setAccountType} icon={Icon} title={label} hint={hint} />
                    ))}
                  </div>
                  {bookingOnly && <p className="mt-1.5 text-xs text-ink-muted">Booking a stay needs a tenant account.</p>}
                </fieldset>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-medium text-ink-strong">
                    First name
                    <input autoComplete="given-name" value={fields.firstName} onChange={set('firstName')} aria-invalid={Boolean(errors.firstName)} className={inputClass} />
                    <FieldError>{errors.firstName}</FieldError>
                  </label>
                  <label className="block text-sm font-medium text-ink-strong">
                    Last name
                    <input autoComplete="family-name" value={fields.lastName} onChange={set('lastName')} aria-invalid={Boolean(errors.lastName)} className={inputClass} />
                    <FieldError>{errors.lastName}</FieldError>
                  </label>
                </div>
                <label className="block text-sm font-medium text-ink-strong">
                  Email
                  <input type="email" autoComplete="email" value={fields.email} onChange={set('email')} aria-invalid={Boolean(errors.email)} className={inputClass} />
                  <FieldError>{errors.email}</FieldError>
                </label>
                <label className="block text-sm font-medium text-ink-strong">
                  Mobile number <span className="font-normal text-ink-muted">(optional)</span>
                  <input type="tel" autoComplete="tel" value={fields.phone} onChange={set('phone')} placeholder="0917 123 4567" className={inputClass} />
                </label>
                <div>
                  <label className="text-sm font-medium text-ink-strong" htmlFor="gate-new-password">Password</label>
                  <PasswordInput id="gate-new-password" value={fields.password} onChange={set('password')} autoComplete="new-password" invalid={Boolean(errors.password)} />
                  <FieldError>{errors.password}</FieldError>
                </div>
                <div>
                  <label className="text-sm font-medium text-ink-strong" htmlFor="gate-confirm-password">Confirm password</label>
                  <PasswordInput id="gate-confirm-password" value={fields.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" invalid={Boolean(errors.confirmPassword)} />
                  <FieldError>{errors.confirmPassword}</FieldError>
                </div>
                {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{errors.form}</p>}
                <button type="submit" disabled={busy} className="btn btn-primary w-full py-2.5">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating account…</> : 'Create account'}</button>
              </form>
            )}
          </div>
        )}
      </div>
    </MarketModal>
  );
}
