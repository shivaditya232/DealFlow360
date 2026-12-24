import React, { useEffect, useRef, useState } from 'react';
import { MailCheck, ShieldCheck, AlertCircle } from 'lucide-react';
import Button from '../ui/Button';
import otpService from '../../services/otp.service';

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Pre-signup email verification widget.
 * Resets verification state AND cooldown whenever the user edits the email
 * to a different address so they are never deadlocked after fixing a typo.
 */
export default function EmailOtpVerifier({ email, emailValid, status, onStatusChange, disabled }) {
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const lastSentFor = useRef(null);
  const currentEmailRef = useRef(email);

  useEffect(() => {
    currentEmailRef.current = email;
  }, [email]);

  useEffect(() => {
    if (lastSentFor.current && lastSentFor.current !== email) {
      if (status !== 'idle') onStatusChange('idle');
      setCode('');
      setInfo('');
      setError('');
      setCooldown(0);
      lastSentFor.current = null;
    }
  }, [email, status, onStatusChange]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSend = async () => {
    if (!emailValid || sending || cooldown > 0) return;
    const requestedEmail = email;
    setSending(true);
    setError('');
    setInfo('');
    try {
      const result = await otpService.request(requestedEmail);
      // Ignore if the user already changed the email field while request was in flight.
      if (currentEmailRef.current !== requestedEmail) return;
      lastSentFor.current = requestedEmail;
      onStatusChange('sent');
      setInfo(
        result?.emailSent === false
          ? 'SMTP is not configured on this server — check the server console for the 6-digit code.'
          : `Code sent to ${requestedEmail}. Expires in 2 minutes.`
      );
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      if (currentEmailRef.current !== requestedEmail) return;
      const backendError = err.response?.data?.error || err.friendlyMessage;
      setError(backendError || 'Could not send a verification code. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (code.length !== 6 || verifying) return;
    setVerifying(true);
    setError('');
    try {
      await otpService.verify(email, code);
      onStatusChange('verified');
      setInfo('Email verified.');
    } catch (err) {
      const backendError = err.response?.data?.error || err.friendlyMessage;
      setError(backendError || 'Incorrect or expired code.');
    } finally {
      setVerifying(false);
    }
  };

  if (status === 'verified') {
    return (
      <div className="df-otp-verified-badge" role="status">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>Email verified</span>
      </div>
    );
  }

  return (
    <div className="df-otp-verifier">
      {status === 'idle' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<MailCheck size={14} />}
          disabled={disabled || !emailValid || sending || cooldown > 0}
          loading={sending}
          loadingText="Sending code…"
          onClick={handleSend}
        >
          {cooldown > 0 ? `Send code in ${cooldown}s` : 'Send verification code'}
        </Button>
      )}

      {status === 'sent' && (
        <div className="df-otp-code-row">
          <input
            id="otp-code"
            name="otpCode"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            disabled={disabled || verifying}
            className="df-input df-otp-code-input df-mono"
            aria-label="Enter the 6-digit code sent to your email"
          />
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={disabled || code.length !== 6 || verifying}
            loading={verifying}
            loadingText="Verifying…"
            onClick={handleVerify}
          >
            Verify
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || sending || cooldown > 0}
            onClick={handleSend}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
          </Button>
        </div>
      )}

      {(error || info) && (
        <div className="df-input-feedback-slot">
          {error ? (
            <div className="df-error-text" role="alert">
              <AlertCircle size={14} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="df-helper-text">{info}</div>
          )}
        </div>
      )}
    </div>
  );
}
