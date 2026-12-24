import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import TopBar from '../../components/layout/TopBar';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import Skeleton from '../../components/ui/Skeleton';
import billingService from '../../services/billing.service';
import { cycleUnit, formatDate, formatMoney } from '../../utils/quotation';

const METHODS = { BANK_TRANSFER: 'Bank transfer', CARD: 'Card', UPI: 'UPI', CHEQUE: 'Cheque', OTHER: 'Other' };
const INVOICE_VARIANT = { PAID: 'success', OVERDUE: 'danger', CREDITED: 'neutral' };

const localToday = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export default function BillingPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [paying, setPaying] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  const load = useCallback(() => {
    billingService.list()
      .then(setData)
      .catch((err) => setError(err.friendlyMessage || 'Could not load billing.'));
  }, []);
  useEffect(load, [load]);

  const cancelSubscription = async (sub) => {
    if (!window.confirm(`Cancel ${sub.customerName}'s subscription to ${sub.productName}? Unused paid time is credited back, and this can't be undone.`)) return;
    setCancellingId(sub.id);
    setError(null);
    setNotice(null);
    try {
      const { refundAmount } = await billingService.cancelSubscription(sub.id);
      setNotice(
        Number(refundAmount) > 0
          ? `Subscription cancelled. ${formatMoney(refundAmount)} was credited to ${sub.customerName}.`
          : 'Subscription cancelled. There was nothing to credit back.'
      );
      load();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not cancel that subscription.');
    } finally {
      setCancellingId(null);
    }
  };

  const open = data?.invoices.filter((i) => !['PAID', 'CREDITED'].includes(i.status)) ?? [];
  const invoices = showAll ? data?.invoices ?? [] : open;
  const outstanding = open.reduce((sum, i) => sum + i.amount, 0);

  return (
    <>
      <TopBar
        title="Billing"
        subtitle={data ? `${open.length} unpaid invoice${open.length === 1 ? '' : 's'} · ${formatMoney(outstanding)} outstanding` : 'Loading…'}
      />
      <div className="df-page" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && <div className="df-status-banner df-status-banner-error" role="alert"><span>{error}</span></div>}
        {notice && <div className="df-status-banner df-status-banner-success" role="status"><span>{notice}</span></div>}

        {!data ? (
          !error && <Card><Skeleton height={260} /></Card>
        ) : (
          <>
            <Card style={{ padding: 0 }}>
              <div className="df-card-header" style={{ padding: '16px 20px' }}>
                <div className="df-card-title">Invoices</div>
                <button type="button" className="df-btn df-btn-outline df-btn-sm" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? 'Show unpaid only' : 'Show all'}
                </button>
              </div>
              {invoices.length === 0 ? (
                <EmptyState
                  icon={<CreditCard size={24} />}
                  title={data.invoices.length ? 'Nothing unpaid' : 'No invoices yet'}
                  description="Invoices are created when an order ships."
                />
              ) : (
                <div className="df-table-wrap">
                  <table className="df-table">
                    <thead>
                      <tr><th>Customer</th><th>Product</th><th>Amount</th><th>Due</th><th>Status</th><th></th></tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id} style={{ cursor: 'default' }}>
                          <td style={{ fontWeight: 600 }}>{inv.customerName}</td>
                          <td>{inv.productName}</td>
                          <td style={{ fontWeight: 700 }}>{formatMoney(inv.amount)}</td>
                          <td className="df-text-muted">{formatDate(inv.dueDate)}</td>
                          <td>
                            <Badge variant={INVOICE_VARIANT[inv.status] || 'warning'} dot>{inv.status}</Badge>
                            {inv.status === 'PAID' && inv.paidAt && (
                              <span className="df-text-sm df-text-muted"> {formatDate(inv.paidAt)}</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {!['PAID', 'CREDITED'].includes(inv.status) && (
                              <button type="button" className="df-btn df-btn-outline df-btn-sm" onClick={() => setPaying(inv)}>
                                Record payment
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card style={{ padding: 0 }}>
              <div className="df-card-header" style={{ padding: '16px 20px' }}>
                <div className="df-card-title">Subscriptions</div>
              </div>
              {data.subscriptions.length === 0 ? (
                <div className="df-text-sm df-text-muted" style={{ padding: '0 20px 20px' }}>No subscriptions yet.</div>
              ) : (
                <div className="df-table-wrap">
                  <table className="df-table">
                    <thead>
                      <tr><th>Customer</th><th>Product</th><th>Amount</th><th>Next billing</th><th>Ends</th><th>Status</th><th></th></tr>
                    </thead>
                    <tbody>
                      {data.subscriptions.map((sub) => {
                        const active = sub.status === 'ACTIVE';
                        return (
                          <tr key={sub.id} style={{ cursor: 'default' }}>
                            <td style={{ fontWeight: 600 }}>{sub.customerName}</td>
                            <td>{sub.productName}</td>
                            <td style={{ fontWeight: 700 }}>{formatMoney(sub.amount)} / {cycleUnit(sub.billingCycle)}</td>
                            <td className="df-text-muted">{active ? formatDate(sub.nextBillingDate) ?? '—' : '—'}</td>
                            <td className="df-text-muted">{formatDate(sub.endsAt) ?? '—'}</td>
                            <td><Badge variant={sub.status === 'ACTIVE' ? 'success' : 'neutral'} dot>{sub.status}</Badge></td>
                            <td style={{ textAlign: 'right' }}>
                              {active && (
                                <button type="button" className="df-btn df-btn-outline df-btn-sm" disabled={cancellingId === sub.id} onClick={() => cancelSubscription(sub)}>
                                  {cancellingId === sub.id ? 'Cancelling…' : 'Cancel'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      <RecordPaymentModal
        invoice={paying}
        onClose={() => setPaying(null)}
        onSaved={() => {
          setNotice(`Payment of ${formatMoney(paying.amount)} from ${paying.customerName} recorded.`);
          setPaying(null);
          load();
        }}
      />
    </>
  );
}

function RecordPaymentModal({ invoice, onClose, onSaved }) {
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [paidOn, setPaidOn] = useState(localToday);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!invoice) return;
    setMethod('BANK_TRANSFER');
    setPaidOn(localToday());
    setError(null);
  }, [invoice]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      // Today means now; an earlier day means noon there, so it stays that date.
      const paidAt = paidOn === localToday() ? undefined : new Date(`${paidOn}T12:00:00`).toISOString();
      await billingService.recordPayment(invoice.id, { method, paidAt });
      onSaved();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not record that payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!invoice} onClose={onClose} title="Record payment">
      {invoice && (
        <form onSubmit={submit}>
          {error && <div className="df-error-text" style={{ marginBottom: 12 }}>{error}</div>}
          <p className="df-text-sm" style={{ marginBottom: 12 }}>
            {invoice.customerName} · {invoice.productName} · <strong>{formatMoney(invoice.amount)}</strong> in full
          </p>
          <Select label="Method" value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input id="payment-date" label="Paid on" type="date" required max={localToday()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <Button type="submit" variant="primary" fullWidth loading={saving} className="df-mt-8">Record payment</Button>
        </form>
      )}
    </Modal>
  );
}
