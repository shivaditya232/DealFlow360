import React from 'react';
import { FileText, ShieldCheck, Truck, Receipt } from 'lucide-react';

const LIFECYCLE_STAGES = [
  { id: 'quotation', step: '01', label: 'Quotation', detail: 'Tiered pricing & live ceilings', icon: FileText },
  { id: 'approval', step: '02', label: 'Approval', detail: 'Risk-routed Manager & Finance', icon: ShieldCheck },
  { id: 'fulfillment', step: '03', label: 'Fulfillment', detail: 'Warehouse allocation & backorders', icon: Truck },
  { id: 'billing', step: '04', label: 'Billing', detail: 'One-time & recurring invoices', icon: Receipt },
];

export default function LoginBrandPanel() {
  return (
    <aside className="df-auth-brand" aria-label="DealFlow360 Overview">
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
          <span className="df-auth-pill">B2B Sales Operations</span>
          <h2 className="df-auth-headline">
            Quiet precision for high-stakes B2B deals.
          </h2>
          <p className="df-auth-lead">
            Control discount ceilings, route multi-stage approvals, coordinate fulfillment, and negotiate directly with customers in one system.
          </p>
        </section>

        <section className="df-auth-stages" aria-label="Quote-to-cash lifecycle">
          {LIFECYCLE_STAGES.map(({ id, step, label, detail, icon: Icon }) => (
            <div key={id} className="df-auth-stage-row">
              <span className="df-auth-stage-step df-mono">{step}</span>
              <span className="df-auth-stage-icon" aria-hidden="true">
                <Icon size={15} strokeWidth={1.9} />
              </span>
              <div className="df-auth-stage-copy">
                <span className="df-auth-stage-label">{label}</span>
                <span className="df-auth-stage-detail">{detail}</span>
              </div>
            </div>
          ))}
        </section>

        <footer className="df-auth-brand-footer">
          <div className="df-foil-frame">
            <div className="df-auth-sample-card">
              <div>
                <div className="df-auth-sample-title">Quote #4829A1F2 · Bharat Precision</div>
                <div className="df-auth-sample-sub">Manager approved → Finance review</div>
              </div>
              <div className="df-auth-sample-amount df-mono">₹4,82,000</div>
            </div>
          </div>
          <div className="df-auth-copyright">
            <span>Internal Workspace &amp; Customer Portal</span>
            <span>&copy; 2026 DealFlow360</span>
          </div>
        </footer>
      </div>
    </aside>
  );
}
