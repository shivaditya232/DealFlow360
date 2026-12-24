import React, { useState } from 'react';
import { Building2, KeyRound, Lock, Mail, AlertCircle, CheckCircle2 } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import PasswordInput from '../ui/PasswordInput';
import authService from '../../services/auth.service';
import otpService from '../../services/otp.service';

/** Two steps: email a 6-digit code, then set a new password. */
export default function ForgotPasswordForm({ initialSlug = '', initialEmail = '', onDone, onCancel }) {
  const [companySlug, setCompanySlug] = useState(initialSlug);
  const [email, setEmail] = useState(initialEmail);
  const [codeSent, setCodeSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.friendlyMessage || err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const result = await otpService.request(email.trim());
      setCodeSent(true);
      setInfo(
        result?.emailSent === false
          ? "Email delivery isn't configured on this server — check the server console for the 6-digit code."
          : `If ${email.trim()} has an account, a 6-digit code is on its way. It expires in 2 minutes.`
      );
    });

  const reset = () =>
    run(async () => {
      await authService.resetPassword({
        companySlug: companySlug.trim().toLowerCase(),
        email: email.trim(),
        otp,
        password,
      });
      onDone({ companySlug: companySlug.trim().toLowerCase(), email: email.trim() });
    });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!companySlug.trim() || !email.trim()) return setError('Enter your company and work email.');
    if (!codeSent) return sendCode();
    if (otp.length !== 6) return setError('Enter the 6-digit code.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    return reset();
  };

  return (
    <form onSubmit={handleSubmit} className="df-auth-form" noValidate>
      {error && (
        <div className="df-status-banner df-status-banner-error" role="alert">
          <AlertCircle size={17} className="df-shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {info && !error && (
        <div className="df-status-banner df-status-banner-success" role="status">
          <CheckCircle2 size={17} className="df-shrink-0" aria-hidden="true" />
          <span>{info}</span>
        </div>
      )}

      <Input
        id="reset-company"
        name="resetCompany"
        label="Company"
        placeholder="e.g. bharat-precision"
        required
        value={companySlug}
        onChange={(e) => setCompanySlug(e.target.value)}
        disabled={busy}
        autoComplete="organization"
        startIcon={<Building2 size={17} />}
      />
      <Input
        id="reset-email"
        name="resetEmail"
        label="Work email"
        type="email"
        placeholder="name@company.com"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={busy || codeSent}
        autoComplete="email"
        startIcon={<Mail size={17} />}
      />
      {codeSent && (
        <>
          <Input
            id="reset-code"
            name="resetCode"
            label="6-digit verification code"
            inputMode="numeric"
            placeholder="000000"
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            disabled={busy}
            autoComplete="one-time-code"
            startIcon={<KeyRound size={17} />}
          />
          <PasswordInput
            id="reset-password"
            name="newPassword"
            label="New password"
            placeholder="At least 8 characters"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            autoComplete="new-password"
            startIcon={<Lock size={17} />}
          />
        </>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={busy}
        loadingText="Please wait…"
        disabled={busy}
      >
        {codeSent ? 'Set new password' : 'Send verification code'}
      </Button>

      <div className="df-form-options">
        <button type="button" className="df-link-btn" onClick={onCancel} disabled={busy}>
          Back to sign in
        </button>
        {codeSent && (
          <button
            type="button"
            className="df-link-btn"
            onClick={() => {
              setCodeSent(false);
              setOtp('');
              setInfo('');
              setError('');
            }}
            disabled={busy}
          >
            Send a new code
          </button>
        )}
      </div>
    </form>
  );
}
