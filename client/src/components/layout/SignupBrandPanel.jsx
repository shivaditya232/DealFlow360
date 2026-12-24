import React from 'react';
import { ShieldCheck, MessageSquare, Receipt } from 'lucide-react';

const PREVIEW_QUOTES = [
  {
    ref: '#4829A1F2',
    company: 'Bharat Precision Pvt Ltd',
    stage: 'Finance Approval · 14% discount',
    amount: '₹4,82,000',
    badge: 'Pending Review',
    variant: 'warning',
  },
  {
    ref: '#4827C410',
    company: 'Deccan Logistics',
    stage: 'Ready for customer confirmation',
    amount: '₹1,97,500',
    badge: 'Approved',
    variant: 'success',
  },
  {
    ref: '#4821F09B',
    company: 'Vanguard Systems',
    stage: 'Counter-offer sent · Annual plan',
    amount: '₹9,24,000',
    badge: 'Negotiating',
    variant: 'violet',
  },
];

const HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Role-gated approval chains' },
  { icon: MessageSquare, label: 'Live customer negotiation' },
  { icon: Receipt, label: 'Automated recurring billing' },
];

export default function SignupBrandPanel() {
  return (
    <aside className="df-auth-brand" aria-label="DealFlow360 Workspace Preview">
      <div className="df-auth-brand-inner">
        <header className="df-auth-brand-header">
          <div className="df-brand-foil-frame">
            <div className="df-sidebar-brand-mark" aria-hidden="true">D</div>
          </div>
          <div>
            <div className="df-auth-wordmark">DealFlow360</div>
            <div className="df-auth-submark">Quote-to-Cash Platform</div>
          </div>
        </header>

        <section className="df-auth-hero">
          <span className="df-auth-pill">Workspace Setup</span>
          <h2 className="df-auth-headline">
            One ledger from first quote to final invoice.
          </h2>
          <p className="df-auth-lead">
            Create a new company workspace as Admin, join an existing team, or access your dedicated Customer Portal.
          </p>
        </section>

        <section aria-label="Active pipeline preview">
          <div className="df-foil-frame">
            <div className="df-auth-ledger">
              <div className="df-auth-ledger-head">
                <span className="df-auth-ledger-title">Pipeline Snapshot</span>
                <span className="df-mono df-auth-ledger-meta">INR (₹)</span>
              </div>
              <div className="df-auth-ledger-rows">
                {PREVIEW_QUOTES.map((item) => (
                  <div key={item.ref} className="df-auth-ledger-row">
                    <div className="df-auth-ledger-entity">
                      <div className="df-auth-ledger-company">{item.company}</div>
                      <div className="df-auth-ledger-stage">{item.stage}</div>
                    </div>
                    <div className="df-auth-ledger-right">
                      <div className="df-auth-ledger-amount df-mono">{item.amount}</div>
                      <span className={`df-badge df-badge-${item.variant}`}>{item.badge}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <footer className="df-auth-brand-footer">
          <div className="df-auth-highlights">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <div key={label} className="df-auth-highlight-item">
                <Icon size={14} aria-hidden="true" />
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="df-auth-copyright">
            <span>Self-governing B2B operations</span>
            <span>&copy; 2026 DealFlow360</span>
          </div>
        </footer>
      </div>
    </aside>
  );
}
