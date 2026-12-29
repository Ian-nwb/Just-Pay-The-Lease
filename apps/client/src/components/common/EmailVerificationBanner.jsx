import React, { useState } from 'react';
import { MailWarning, RefreshCw } from 'lucide-react';
import { authApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export const EmailVerificationBanner = ({ onNavigate }) => {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const [resending, setResending] = useState(false);

  if (!isAuthenticated || !user || user.emailVerified !== false) return null;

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

  return (
    <div role="status" className="border-b border-warning-line bg-warning-bg px-4 py-2.5 text-sm text-warning-ink">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2">
          <MailWarning className="h-4 w-4 shrink-0" />
          <span>
            Confirm your email (<strong>{user.email}</strong>) to message hosts, book stays, post, or publish listings.
          </span>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/verify-email')}
            className="btn btn-secondary btn-sm"
          >
            Enter code
          </button>
          <button
            type="button"
            disabled={resending}
            onClick={handleResend}
            className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
            {resending ? 'Sending…' : 'Resend email'}
          </button>
        </div>
      </div>
    </div>
  );
};
