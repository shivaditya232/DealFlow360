import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import authService from '../services/auth.service';
import authStorage from '../utils/authStorage';
import { disconnectSocket } from '../lib/socket';
import { INTERNAL_ROLES } from '../config/roleAccess';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => authStorage.getToken());
  const [user, setUser] = useState(() => authStorage.getUser());
  const [customer, setCustomer] = useState(() => authStorage.getCustomer());
  const [accountType, setAccountType] = useState(() => authStorage.getAccountType());
  const [landing, setLanding] = useState(() => authStorage.getLanding());
  const [isLoading, setIsLoading] = useState(true);

  // Synchronize state with storage on mount
  useEffect(() => {
    const storedToken = authStorage.getToken();
    const storedUser = authStorage.getUser();
    const storedCustomer = authStorage.getCustomer();
    const storedAccountType = authStorage.getAccountType();
    const storedLanding = authStorage.getLanding();

    setToken(storedToken);
    setUser(storedUser);
    setCustomer(storedCustomer);
    setAccountType(storedAccountType);
    setLanding(storedLanding);
    setIsLoading(false);
  }, []);

  // Stores a session for this tab. The live-update socket authenticates once, when
  // it connects, so it has to be dropped or it would keep the previous account.
  const startSession = useCallback((data) => {
    const session = {
      token: data.token,
      user: data.user || null,
      customer: data.customer || null,
      landing: data.landing,
      accountType: data.user ? 'INTERNAL' : data.customer ? 'CUSTOMER' : null,
    };
    disconnectSocket();
    authStorage.setAuth(session);
    setToken(session.token);
    setUser(session.user);
    setCustomer(session.customer);
    setAccountType(session.accountType);
    setLanding(session.landing);
    return data;
  }, []);

  const login = useCallback(
    async (credentials) => startSession(await authService.login(credentials)),
    [startSession]
  );

  const otpLogin = useCallback(
    async (credentials) => startSession(await authService.otpLogin(credentials)),
    [startSession]
  );

  // Joining an existing company returns no session until its Admin approves.
  const signup = useCallback(async (payload) => {
    const data = await authService.signup(payload);
    return data.token ? startSession(data) : data;
  }, [startSession]);

  const logout = useCallback(() => {
    disconnectSocket();
    authStorage.clearAuth();
    setToken(null);
    setUser(null);
    setCustomer(null);
    setAccountType(null);
    setLanding(null);
  }, []);

  // A stored session that is missing its account details can't be routed anywhere,
  // so it counts as signed out instead of bouncing between guarded pages.
  const isAuthenticated = Boolean(
    token && (accountType === 'CUSTOMER' ? customer : INTERNAL_ROLES.includes(user?.role))
  );

  const value = {
    user,
    customer,
    token,
    accountType,
    role: user?.role || null,
    landing,
    isAuthenticated,
    isLoading,
    login,
    otpLogin,
    signup,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
