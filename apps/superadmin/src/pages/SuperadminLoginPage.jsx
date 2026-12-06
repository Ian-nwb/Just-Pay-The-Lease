import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, Sparkles, ArrowRight, ShieldAlert } from 'lucide-react';
import { loginSuperadmin, verifySuperadminTwoFactor } from '../services/superadminApi';

export const SuperadminLoginPage = ({ onLoginSuccess = () => {} }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [code, setCode] = useState('');

  const handleCode = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifySuperadminTwoFactor({ challengeToken, code: code.trim() });
      onLoginSuccess();
    } catch (err) {
      setError(err.message || 'That code is not valid.');
      if (/expired|again/i.test(err.message || '')) { setChallengeToken(''); setCode(''); }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Please provide email and password.');
      return;
    }

    setLoading(true);

    try {
      const result = await loginSuperadmin({
        email: email.trim(),
        password: password.trim(),
      });
      if (result.twoFactorRequired) {
        setChallengeToken(result.challengeToken);
        return;
      }
      onLoginSuccess();
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-sunken text-ink-strong font-sans flex items-center justify-center p-4 ">
      
      {/* Background Cyber Grid Effects */}

      <div className="card-pop relative w-full max-w-md p-8 space-y-6">
        
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-md bg-brand text-brand-ink flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>


          <h1 className="text-2xl font-semibold tracking-tight text-ink-strong">JPTL Superadmin</h1>
          <p className="text-xs text-ink-muted font-sans">
            Sign in with your administrator account and authenticator.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {challengeToken && (
          <form onSubmit={handleCode} className="space-y-4 font-mono text-xs">
            <p className="text-ink-soft font-sans text-sm">Enter the 6-digit code from your authenticator app, or a recovery code.</p>
            <input
              autoFocus
              required
              autoComplete="one-time-code"
              maxLength={11}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              aria-label="Verification code"
              className="w-full px-3 py-3 rounded-xl bg-surface-sunken border border-line text-ink-strong text-center text-lg tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button type="submit" disabled={loading || !code.trim()} className="btn btn-primary w-full font-grotesk text-xs">{loading ? 'Verifying…' : 'Verify and continue'}</button>
            <button type="button" onClick={() => { setChallengeToken(''); setCode(''); setError(''); }} className="w-full text-ink-muted underline">Start over</button>
          </form>
        )}

        {/* Login Form */}
        {!challengeToken && <form onSubmit={handleLogin} className="space-y-4 font-mono text-xs">
          
          <div className="space-y-1">
            <label className="text-[11px] text-ink-muted block font-semibold">Superadmin Account Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-3 text-ink-muted" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@jptl.sys"
                required
                autoComplete="off"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-sunken border border-line text-ink-strong  focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-ink-muted block font-semibold">Master Access Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-3 text-ink-muted" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                autoComplete="new-password"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-sunken border border-line text-ink-strong  focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-brand btn-icon w-full py-3 font-grotesk text-xs flex items-center justify-center gap-2 mt-2 cursor-pointer"
          >
            {loading ? (
              <span>Authenticating Credentials…</span>
            ) : (
              <>
                <span>Authenticate & Access Command Center</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>}



      </div>
    </div>
  );
};
export default SuperadminLoginPage;
