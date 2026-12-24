import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Building2, Mail, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import PasswordInput from '../ui/PasswordInput';
import AccountTypeSelector from './AccountTypeSelector';
import PasswordStrength from './PasswordStrength';
import EmailOtpVerifier from './EmailOtpVerifier';
import { useAuth } from '../../context/AuthContext';
import { validateSignupForm, validateSignupField } from '../../validators/auth.validator';

export default function SignupForm({ onSubmitSuccess }) {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const redirectTimerRef = useRef(null);

  const [formData, setFormData] = useState({
    fullName: '',
    companySlug: '',
    email: '',
    password: '',
    confirmPassword: '',
    roleKey: null,
    accountType: null,
    role: null,
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState(null);
  const [otpStatus, setOtpStatus] = useState('idle');
  const [pendingMessage, setPendingMessage] = useState(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  // Reuse the same Zod email check instead of a diverging regex.
  const emailIsValid =
    formData.email.trim().length > 0 &&
    !validateSignupField('email', formData.email.trim(), formData);

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updatedData = { ...formData, [name]: value };
    setFormData(updatedData);

    if (errors[name]) {
      const fieldError = validateSignupField(name, value, updatedData);
      if (!fieldError) {
        setErrors((prev) => ({ ...prev, [name]: '' }));
      }
    }

    if (name === 'password' && errors.confirmPassword && formData.confirmPassword) {
      if (formData.confirmPassword === value) {
        setErrors((prev) => ({ ...prev, confirmPassword: '' }));
      }
    }

    if (submitFeedback) setSubmitFeedback(null);
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    const fieldError = validateSignupField(name, value, formData);
    setErrors((prev) => ({ ...prev, [name]: fieldError }));
  };

  const handleRoleSelect = ({ key, accountType, role }) => {
    const updatedData = { ...formData, roleKey: key, accountType, role };
    setFormData(updatedData);

    if (errors.roleKey) {
      const roleError = validateSignupField('roleKey', key, updatedData);
      if (!roleError) {
        setErrors((prev) => ({ ...prev, roleKey: '' }));
      }
    }
    if (submitFeedback) setSubmitFeedback(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const { isValid, errors: validationErrors } = validateSignupForm(formData);

    if (!isValid) {
      setErrors(validationErrors);
      const firstKey = Object.keys(validationErrors)[0];
      const targetElementId =
        firstKey === 'password'
          ? 'password'
          : firstKey === 'confirmPassword'
          ? 'confirmPassword'
          : firstKey === 'roleKey'
          ? 'role-option-SALES_REP'
          : `df-input-${firstKey}`;

      const el = document.getElementById(targetElementId);
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    if (otpStatus !== 'verified') {
      setSubmitFeedback({
        type: 'error',
        message: 'Verify your email with the 6-digit code before creating your account.',
      });
      document.getElementById('df-input-email')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    setSubmitFeedback(null);

    const payload = {
      name: formData.fullName.trim(),
      companySlug: formData.companySlug.trim().toLowerCase(),
      email: formData.email.trim(),
      password: formData.password,
      accountType: formData.accountType,
      role: formData.role || undefined,
    };

    try {
      const response = await signup(payload);

      if (response.pendingApproval) {
        setPendingMessage(response.message);
        return;
      }

      const destination = response.landing === 'PORTAL' ? '/portal' : '/dashboard';
      const destinationName = response.landing === 'PORTAL' ? 'Customer Portal' : 'Dashboard';
      const companyCreatedNote = response.company?.isNewCompany
        ? ` You created the "${response.company.name}" workspace as Admin.`
        : '';

      setSubmitFeedback({
        type: 'success',
        message: `Account created.${companyCreatedNote} Redirecting to ${destinationName}…`,
      });

      if (onSubmitSuccess) onSubmitSuccess(response);

      redirectTimerRef.current = setTimeout(() => {
        navigate(destination, { replace: true });
      }, 350);
    } catch (err) {
      const status = err.response ? err.response.status : null;
      const backendError = err.response?.data?.error;
      const validationDetails = err.response?.data?.details;

      let message = 'Registration could not be completed. Please try again.';
      if (status === null) {
        message = "Can't reach the server. Check your connection and try again.";
      } else if (status === 409) {
        message = backendError || 'A company or account with these details already exists.';
        const lower = (backendError || '').toLowerCase();
        if (lower.includes('company') || lower.includes('workspace') || lower.includes('slug')) {
          setErrors((prev) => ({ ...prev, companySlug: backendError }));
        } else if (lower.includes('email')) {
          setErrors((prev) => ({ ...prev, email: backendError }));
        }
      } else if (status === 404) {
        message = backendError || 'Company not found';
        setErrors((prev) => ({ ...prev, companySlug: message }));
      } else if (status === 400) {
        message = backendError || 'Validation failed';
        if (validationDetails?.fieldErrors) {
          const fieldIssues = Object.entries(validationDetails.fieldErrors)
            .map(([field, msgs]) => `${field}: ${msgs.join(', ')}`)
            .join('; ');
          if (fieldIssues) message += ` (${fieldIssues})`;
        }
      } else if (status === 429) {
        message = backendError || 'Too many attempts. Please try again later.';
      } else if (status === 500) {
        message = backendError || 'Internal server error';
      } else if (backendError) {
        message = backendError;
      }

      setSubmitFeedback({ type: 'error', message });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (pendingMessage) {
    return (
      <div className="df-auth-form-container">
        <header className="df-auth-form-header">
          <h1 className="df-auth-form-title">Waiting for approval</h1>
          <p className="df-auth-form-subtitle">Your request has been sent to the workspace Admin.</p>
        </header>
        <div className="df-status-banner df-status-banner-success" role="status">
          <CheckCircle2 size={17} className="df-shrink-0" aria-hidden="true" />
          <span>{pendingMessage}</span>
        </div>
        <footer className="df-auth-form-footer">
          <Link to="/login" className="df-auth-switch-link">
            Back to sign in
          </Link>
        </footer>
      </div>
    );
  }

  return (
    <div className="df-auth-form-container">
      <header className="df-auth-form-header">
        <h1 className="df-auth-form-title">Create your account</h1>
        <p className="df-auth-form-subtitle">Set up your DealFlow360 workspace access.</p>
      </header>

      {submitFeedback && (
        <div
          className={`df-status-banner df-status-banner-${submitFeedback.type} animate-fade-in`}
          role={submitFeedback.type === 'error' ? 'alert' : 'status'}
        >
          {submitFeedback.type === 'success' ? (
            <CheckCircle2 size={17} className="df-shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle size={17} className="df-shrink-0" aria-hidden="true" />
          )}
          <span>{submitFeedback.message}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="df-auth-form" noValidate>
        <Input
          id="df-input-fullName"
          name="fullName"
          label="Full name"
          placeholder="e.g. Priya Sharma"
          value={formData.fullName}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.fullName}
          required
          disabled={isSubmitting}
          autoComplete="name"
          startIcon={<User size={17} />}
        />

        <Input
          id="df-input-companySlug"
          name="companySlug"
          label="Company"
          placeholder="e.g. bharat-precision"
          helperText="Enter an existing workspace slug to request access, or a new one to create your company as Admin."
          value={formData.companySlug}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.companySlug}
          required
          disabled={isSubmitting}
          autoComplete="organization"
          startIcon={<Building2 size={17} />}
        />

        <Input
          id="df-input-email"
          name="email"
          label="Work email"
          type="email"
          placeholder="name@company.com"
          value={formData.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.email}
          required
          disabled={isSubmitting}
          autoComplete="email"
          startIcon={<Mail size={17} />}
        />

        <EmailOtpVerifier
          email={formData.email.trim()}
          emailValid={emailIsValid}
          status={otpStatus}
          onStatusChange={setOtpStatus}
          disabled={isSubmitting}
        />

        <div className="df-password-field-group">
          <PasswordInput
            id="password"
            name="password"
            label="Password"
            placeholder="At least 8 characters"
            value={formData.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.password}
            required
            disabled={isSubmitting}
            autoComplete="new-password"
            startIcon={<Lock size={17} />}
          />
          <PasswordStrength password={formData.password} />
        </div>

        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          label="Confirm password"
          placeholder="Re-enter password"
          value={formData.confirmPassword}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.confirmPassword}
          required
          disabled={isSubmitting}
          autoComplete="new-password"
          startIcon={<Lock size={17} />}
        />

        <AccountTypeSelector
          value={formData.roleKey}
          onChange={handleRoleSelect}
          error={errors.roleKey}
          disabled={isSubmitting}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={isSubmitting}
          loadingText="Creating account…"
          disabled={isSubmitting}
        >
          Create account
        </Button>
      </form>

      <footer className="df-auth-form-footer">
        <span>Already have an account?</span>
        <Link to="/login" className="df-auth-switch-link">
          Sign in
        </Link>
      </footer>
    </div>
  );
}
