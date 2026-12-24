import api from '../lib/api';
import { clearAuth } from '../utils/authStorage';

/**
 * Authentication Service
 * 
 * Directly maps to backend endpoints:
 * - POST /api/auth/login
 * - POST /api/auth/signup
 */
export const authService = {
  /**
   * Authenticate user or customer
   * @param {{ companySlug: string, email: string, password: string }} credentials
   * @returns {Promise<{ token: string, landing: string, user?: object, customer?: object }>}
   */
  login: async ({ companySlug, email, password }) => {
    const response = await api.post('/auth/login', {
      companySlug,
      email,
      password,
    });
    return response.data;
  },

  /**
   * Register a new internal user or customer account
   * @param {{
   *   companySlug: string,
   *   accountType: 'INTERNAL' | 'CUSTOMER',
   *   email: string,
   *   password: string,
   *   name: string,
   *   role?: 'SALES_REP' | 'MANAGER' | 'FINANCE' | 'ADMIN'
   * }} payload
   * @returns {Promise<object>} a session, or { pendingApproval: true, message } with no
   *   token when joining an existing company, until its Admin approves the account
   */
  signup: async (payload) => {
    const response = await api.post('/auth/signup', payload);
    return response.data;
  },

  /**
   * Request an OTP for email verification / login
   * @param {string} email
   * @returns {Promise<{ message: string, expiresInSeconds: number }>}
   */
  requestOtp: async (email) => {
    const response = await api.post('/otp/request', { email });
    return response.data;
  },

  /**
   * Verify an OTP
   * @param {string} email
   * @param {string} otp
   * @returns {Promise<{ verified: boolean }>}
   */
  verifyOtp: async (email, otp) => {
    const response = await api.post('/otp/verify', { email, otp });
    return response.data;
  },

  /**
   * Direct OTP login
   * @param {{ email: string, otp: string, companySlug?: string }} payload
   * @returns {Promise<{ token: string, landing: string, user?: object, customer?: object }>}
   */
  otpLogin: async ({ email, otp, companySlug }) => {
    const response = await api.post('/auth/otp-login', { email, otp, companySlug });
    return response.data;
  },

  /**
   * Set a new password with a code from /otp/request.
   * @param {{ companySlug: string, email: string, otp: string, password: string }} payload
   */
  resetPassword: async (payload) => (await api.post('/auth/reset-password', payload)).data,

  /**
   * Admin-only: list this company's internal users (Team page).
   * @returns {Promise<Array<{ id, name, email, role, isActive }>>}
   */
  listTeamMembers: async () => {
    const response = await api.get('/auth/team-members');
    return response.data;
  },

  /**
   * Admin-only: directly create a MANAGER/FINANCE/SALES_REP/ADMIN teammate
   * in the Admin's own company. `email` must already be OTP-verified via
   * otpService (same request/verify flow as signup) before this is called.
   * @param {{ name: string, email: string, password: string, role: string }} payload
   */
  createTeamMember: async (payload) => {
    const response = await api.post('/auth/team-members', payload);
    return response.data;
  },

  /**
   * Admin-only: edit a teammate's name/role, or approve/deactivate the account.
   * @param {string} id
   * @param {{ name?: string, role?: string, isActive?: boolean }} payload
   */
  updateTeamMember: async (id, payload) => {
    const response = await api.patch(`/auth/team-members/${id}`, payload);
    return response.data;
  },

  /**
   * Admin-only: remove a teammate. Someone with history is deactivated instead
   * ({ deactivated: true }) so their quotations and approvals stay intact.
   * @param {string} id
   */
  removeTeamMember: async (id) => {
    const response = await api.delete(`/auth/team-members/${id}`);
    return response.data;
  },

  /**
   * Centralized client logout
   */
  logout: () => {
    clearAuth();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  },
};

export default authService;
