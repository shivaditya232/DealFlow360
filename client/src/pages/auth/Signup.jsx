import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SignupBrandPanel from '../../components/layout/SignupBrandPanel';
import SignupForm from '../../components/auth/SignupForm';
import ThemeToggle from '../../components/ui/ThemeToggle';
import { useAuth } from '../../context/AuthContext';

export default function Signup() {
  const navigate = useNavigate();
  const { isAuthenticated, landing } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      navigate(landing === 'PORTAL' ? '/portal' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, landing, navigate]);

  return (
    <div className="df-auth-layout">
      <SignupBrandPanel />

      <main className="df-auth-form-panel df-auth-form-panel-top">
        <div className="df-auth-topbar">
          <ThemeToggle />
        </div>
        <SignupForm />
      </main>
    </div>
  );
}
