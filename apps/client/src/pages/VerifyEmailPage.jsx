import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, AlertCircle, RefreshCw } from 'lucide-react';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PublicPage } from '../components/public/PublicPage';
import { homeFor } from '../utils/roles';

export const VerifyEmailPage = ({ onNavigate }) => {
  const { user, isAuthenticated, updateUser } = useAuth();
  const toast = useToast();
  const params = new URLSearchParams(window.location.search);
  const tokenFromUrl = params.get('token') || '';

  const [status, setStatus] = useState(tokenFromUrl ? 'verifying' : 'idle'); // idle | verifying | verified | error
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!tokenFromUrl) return;
    let active = true;
    setStatus('verifying');
    authApi.verifyEmail({ token: tokenFromUrl })
      .then((res) => {
        if (!active) return;
        setStatus('verified');
        setMessage(res.message || 'Your email address has been verified.');
        if (isAuthenticated && user) {
          updateUser({ emailVerified: true });
        }
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(err.message || 'This verification link is invalid or has expired.');
      });
    return () => { active = false; };
  }, [tokenFromUrl]);

  const handleCodeSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const payload = isAuthenticated ? { code } : { email, code };
      const res = await authApi.verifyEmail(payload);
      setStatus('verified');
      setMessage(res.message || 'Your email address has been verified.');
      if (isAuthenticated && user) {
        updateUser({ emailVerified: true });
      }
      toast.success('Email verified.');
    } catch (err) {
      setStatus('error');
      setMessage(err.message || 'Invalid or expired verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      const res = await authApi.resendVerification();
      toast.success(res.message || 'Verification email sent.');
    } catch (err) {
      toast.error(err.message || 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const continueHref = isAuthenticated ? homeFor(user?.role) : '/login';

  return (
    <PublicPage title="Verify your email" onNavigate={onNavigate}>
      <div className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <div className="card w-full space-y-5 p-6 sm:p-8">
          {status === 'verifying' ? (
            <div className="space-y-3 py-6 text-center" role="status">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-cta-fill" />
              <h1 className="title-section">Verifying your email…</h1>
              <p className="text-sm text-ink-muted">Please wait a moment.</p>
            </div>
          ) : status === 'verified' ? (
            <div className="space-y-4 text-center" role="status">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <h1 className="title-section">Email verified</h1>
              <p className="text-sm text-ink-muted">{message}</p>
              <button type="button" onClick={() => onNavigate(continueHref)} className="btn btn-primary w-full">
                {isAuthenticated ? 'Continue to JPTL' : 'Sign in'}
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1 text-center">
                <Mail className="mx-auto h-8 w-8 text-ink-muted" />
                <h1 className="title-section">Verify your email</h1>
                <p className="text-sm text-ink-muted">
                  Enter the 6-digit code from your verification email, or click the link we sent you.
                </p>
              </div>

              {status === 'error' && message && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger-line bg-danger-bg p-3 text-sm text-danger-ink">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{message}</span>
                </div>
              )}

              <form onSubmit={handleCodeSubmit} className="space-y-4">
                {!isAuthenticated && (
                  <label className="block space-y-1 text-sm">
                    <span className="font-medium text-ink-strong">Email address</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="input w-full"
                    />
                  </label>
                )}
                <label className="block space-y-1 text-sm">
                  <span className="font-medium text-ink-strong">6-digit code</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="input w-full text-center font-mono text-lg tracking-[0.4em]"
                  />
                </label>
                <button type="submit" disabled={busy || code.length !== 6} className="btn btn-primary w-full">
                  {busy ? 'Verifying…' : 'Verify email'}
                </button>
              </form>

              {isAuthenticated && user?.emailVerified === false && (
                <div className="border-t border-line pt-4 text-center">
                  <p className="text-xs text-ink-muted">Didn’t get the email at {user.email}?</p>
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResend}
                    className="btn btn-secondary btn-sm mt-2 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {resending ? 'Sending…' : 'Resend verification email'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PublicPage>
  );
};
