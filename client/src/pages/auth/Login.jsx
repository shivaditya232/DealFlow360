import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Mail, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PasswordInput from '../../components/ui/PasswordInput';
import ThemeToggle from '../../components/ui/ThemeToggle';
import ForgotPasswordForm from '../../components/auth/ForgotPasswordForm';
import LoginBrandPanel from '../../components/layout/LoginBrandPanel';
import { useAuth } from '../../context/AuthContext';
import { validateLoginForm, validateLoginField } from '../../validators/auth.validator';

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated, landing } = useAuth();

  const [formData, setFormData] = useState({
    companySlug: '',
    email: '',
    password: '',
  });
  const [resetting, setResetting] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState(null);

  useEffect(() => {
    if (isAuthenticated) {
      const destination = landing === 'PORTAL' ? '/portal' : '/dashboard';
      navigate(destination, { replace: true });
    }
  }, [isAuthenticated, landing, navigate]);

  const handleChange = (e) => {
    const { name, value: fieldValue } = e.target;
    const nextData = { ...formData, [name]: fieldValue };
    setFormData(nextData);

    if (errors[name]) {
      const fieldError = validateLoginField(name, fieldValue, nextData);
      if (!fieldError) {
        setErrors((prev) => ({ ...prev, [name]: '' }));
      }
    }

    if (submitFeedback) setSubmitFeedback(null);
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    const fieldError = validateLoginField(name, value, formData);
    setErrors((prev) => ({ ...prev, [name]: fieldError }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const { isValid, errors: validationErrors } = validateLoginForm({
      companySlug: formData.companySlug,
      email: formData.email,
      password: formData.password,
    });

    if (!isValid) {
      setErrors(validationErrors);
      const firstErrorField = Object.keys(validationErrors)[0];
      const element = document.getElementById(
        firstErrorField === 'password' ? 'password' : `df-input-${firstErrorField}`
      );
      if (element) element.focus();
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    setSubmitFeedback(null);

    try {
      const response = await login({
        companySlug: formData.companySlug.trim().toLowerCase(),
        email: formData.email.trim(),
        password: formData.password,
      });

      const destination = response.landing === 'PORTAL' ? '/portal' : '/dashboard';
      navigate(destination, { replace: true });
    } catch (error) {
      const status = error.response ? error.response.status : null;
      const backendError = error.response?.data?.error;

      let message = 'Unable to sign in. Please try again.';
      if (status === null) {
        message = "Can't reach the server. Check your connection and try again.";
      } else if (status === 401) {
        message = backendError || 'Invalid credentials';
      } else if (status === 404) {
        message = backendError || 'Company not found';
      } else if (status === 429) {
        message = backendError || 'Too many failed login attempts. Try again in a few minutes.';
      } else if (status === 400) {
        message = backendError || 'Validation failed';
      } else if (status === 409) {
        message = backendError || 'Conflict occurred. Please check your credentials.';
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

  return (
    <div className="df-auth-layout">
      <LoginBrandPanel />

      <main className="df-auth-form-panel">
        <div className="df-auth-topbar">
          <ThemeToggle />
        </div>

        <div className="df-auth-form-container">
          <header className="df-auth-form-header">
            <h1 className="df-auth-form-title">
              {resetting ? 'Reset your password' : 'Welcome back'}
            </h1>
            <p className="df-auth-form-subtitle">
              {resetting
                ? "We'll email you a 6-digit code to verify your account."
                : 'Sign in with your organization slug and work credentials.'}
            </p>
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

          {resetting ? (
            <ForgotPasswordForm
              initialSlug={formData.companySlug}
              initialEmail={formData.email}
              onCancel={() => {
                setSubmitFeedback(null);
                setResetting(false);
              }}
              onDone={(account) => {
                setFormData({ ...account, password: '' });
                setErrors({});
                setResetting(false);
                setSubmitFeedback({
                  type: 'success',
                  message: 'Password updated. Sign in with your new password.',
                });
              }}
            />
          ) : (
            <form onSubmit={handleSubmit} className="df-auth-form" noValidate>
              <Input
                id="df-input-companySlug"
                name="companySlug"
                label="Company"
                type="text"
                placeholder="e.g. bharat-precision"
                value={formData.companySlug}
                onChange={handleChange}
                onBlur={handleBlur}
                error={errors.companySlug}
                helperText="Your organization's unique workspace slug"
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

              <PasswordInput
                id="password"
                name="password"
                label="Password"
                placeholder="••••••••••••"
                value={formData.password}
                onChange={handleChange}
                onBlur={handleBlur}
                error={errors.password}
                required
                disabled={isSubmitting}
                autoComplete="current-password"
                startIcon={<Lock size={17} />}
              />

              <div className="df-form-options" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="df-link-btn"
                  onClick={() => {
                    setSubmitFeedback(null);
                    setResetting(true);
                  }}
                >
                  Forgot password?
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={isSubmitting}
                loadingText="Signing in…"
                disabled={isSubmitting}
              >
                Sign in
              </Button>
            </form>
          )}

          <footer className="df-auth-form-footer">
            <span>Don't have an account?</span>
            <Link to="/signup" className="df-auth-switch-link">
              Create account
            </Link>
          </footer>
        </div>
      </main>
    </div>
  );
}
