import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// First match wins, so more specific paths come first.
const TITLES = [
  [/^\/login/, 'Sign In'],
  [/^\/signup/, 'Create Account'],
  [/\/negotiation$/, 'Negotiation'],
  [/^\/portal/, 'Customer Portal'],
  [/^\/dashboard/, 'Dashboard'],
  [/^\/quotations\/./, 'Quotation'],
  [/^\/quotations/, 'Quotations'],
  [/^\/deal-health/, 'Deal Health'],
  [/^\/approvals/, 'Approvals'],
  [/^\/reports/, 'Reports'],
  [/^\/billing/, 'Billing'],
  [/^\/admin/, 'Admin & Stock'],
  [/^\/products\/config/, 'Discount Rules'],
  [/^\/products/, 'Products'],
  [/^\/team/, 'Team'],
];

/** Keeps the browser tab title in step with the current page. */
export default function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1];
    document.title = title ? `${title} | DealFlow360` : 'DealFlow360';
  }, [pathname]);
  return null;
}
