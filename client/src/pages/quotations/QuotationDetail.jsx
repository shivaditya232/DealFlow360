import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Sparkles, Send, MessageSquare, ChevronRight, Pencil, RotateCcw, Ban } from 'lucide-react';
import TopBar from '../../components/layout/TopBar';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Skeleton from '../../components/ui/Skeleton';
import AddLineModal from './AddLineModal';
import EditLineModal from './EditLineModal';
import quotationService from '../../services/quotation.service';
import configService from '../../services/config.service';
import useQuotationSocket from '../../hooks/useQuotationSocket';
import { describeBilling, formatDate, isExpired, statusLabel, statusVariant } from '../../utils/quotation';

export default function QuotationDetail() {
  const { id } = useParams();
  const [quotation, setQuotation] = useState(null);
  const [upsell, setUpsell] = useState([]);
  const [discountLimits, setDiscountLimits] = useState(null);
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => {
    quotationService.detail(id).then(setQuotation).catch(() => setError('Could not load this quotation.'));
    quotationService.upsellSuggestions(id).then(setUpsell).catch(() => {});
  }, [id]);

  useEffect(load, [load]);
  useEffect(() => { configService.getDiscountLimits().then(setDiscountLimits).catch(() => {}); }, []);

  // Live updates: any broadcast for this quotation (a new/countered/accepted
  // proposal, a status change from the approval chain, etc.) just re-fetches
  // rather than patching state in place — several backend services can touch
  // the same quotation and we want a single source of truth per refresh.
  useQuotationSocket(id, load);

  const isDraft = quotation?.status === 'DRAFT';
  const expired = ['APPROVED', 'NEGOTIATING'].includes(quotation?.status) && isExpired(quotation);
  const canReopen = quotation?.status === 'REJECTED' || expired;
  const canCancel = quotation && !['CONFIRMED', 'FULFILLED', 'CANCELLED'].includes(quotation.status);

  const handleDeleteLine = async (lineId) => {
    try {
      await quotationService.deleteLine(id, lineId);
      load();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not remove that line.');
    }
  };

  const handleAddUpsell = async (productId) => {
    try {
      await quotationService.addLine(id, { productId, quantity: 1, discountPercent: 0 });
      load();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not add that suggestion.');
    }
  };

  const changeStatus = async (action, successNotice) => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(successNotice);
      load();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not update this quotation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = () =>
    changeStatus(() => quotationService.reopen(id), 'Back in draft — revise it and submit again.');

  const handleCancel = () => {
    if (!window.confirm("Cancel this quotation? This can't be undone.")) return;
    changeStatus(() => quotationService.cancel(id), 'Quotation cancelled.');
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await quotationService.submit(id);
      setNotice(
        result.status === 'APPROVED'
          ? 'Auto-approved — within discount limits.'
          : 'Submitted — routed for approval.'
      );
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not submit for approval.');
    } finally {
      setSubmitting(false);
    }
  };

  if (error && !quotation) {
    return (
      <div className="df-page">
        <div className="df-error-text">{error}</div>
      </div>
    );
  }

  return (
    <>
      <TopBar
        title={
          <span className="df-row-gap-8">
            <Link to="/quotations" className="df-icon-btn" style={{ display: 'inline-flex' }}>
              <ArrowLeft size={15} />
            </Link>
            {quotation ? `${quotation.customer.name}` : <Skeleton width={140} height={20} />}
          </span>
        }
        subtitle={quotation ? `Quotation ${quotation.id.slice(0, 8)} · Rep ${quotation.rep?.name ?? '—'}` : undefined}
        actions={
          quotation && (
            <>
              <Badge variant={statusVariant(quotation.status)} dot>{statusLabel(quotation.status)}</Badge>
              {expired && <Badge variant="danger">Expired</Badge>}
              {canCancel && (
                <button type="button" className="df-btn df-btn-outline df-btn-sm" onClick={handleCancel} disabled={submitting}>
                  <Ban size={14} /> Cancel Quotation
                </button>
              )}
              {canReopen && (
                <button type="button" className="df-btn df-btn-primary df-btn-sm" onClick={handleReopen} disabled={submitting}>
                  <RotateCcw size={14} /> Reopen as Draft
                </button>
              )}
              {isDraft && (
                <button type="button" className="df-btn df-btn-primary df-btn-sm" onClick={handleSubmit} disabled={submitting || quotation.lines.length === 0}>
                  <Send size={14} /> {submitting ? 'Submitting…' : 'Submit for Approval'}
                </button>
              )}
            </>
          )
        }
      />

      <div className="df-page">
        {error && <div className="df-error-text df-mt-8" style={{ marginBottom: 16 }}>{error}</div>}
        {notice && <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 10, background: 'var(--color-success-50)', color: 'var(--color-success-700)', fontSize: 13, fontWeight: 600 }}>{notice}</div>}

        {!quotation ? (
          <Card><Skeleton height={220} /></Card>
        ) : (
          <div className="df-split">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <Card style={{ padding: 0 }}>
                <div className="df-card-header" style={{ padding: '18px 20px 0' }}>
                  <div>
                    <div className="df-card-title">Line Items</div>
                    <div className="df-card-subtitle">{quotation.customer.tier} tier · discount checked live against each line's own limit</div>
                  </div>
                  {isDraft && (
                    <button type="button" className="df-btn df-btn-outline df-btn-sm" onClick={() => setAddLineOpen(true)}>
                      <Plus size={14} /> Add Product
                    </button>
                  )}
                </div>

                <div className="df-table-wrap" style={{ marginTop: 12 }}>
                  <table className="df-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Qty</th>
                        <th>Price</th>
                        <th>Discount</th>
                        <th>Limit</th>
                        <th>Status</th>
                        {isDraft && <th></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {quotation.lines.map((line) => (
                        <tr key={line.id} style={{ cursor: 'default' }}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{line.product.name}</div>
                            <div className="df-text-sm df-text-muted">
                              {line.product.category}{line.variant ? ` · ${line.variant.attributeValue}` : ''}
                            </div>
                            {line.lineType === 'RECURRING' && (
                              <div className="df-text-sm df-text-muted">{describeBilling(line, line.lineTotal)}</div>
                            )}
                          </td>
                          <td>{line.quantity}</td>
                          <td>${Number(line.unitPrice).toLocaleString()}</td>
                          <td>{Number(line.discountPercent)}%</td>
                          <td className="df-text-muted">{line.limit}%</td>
                          <td>
                            <span className={`df-line-status ${line.status.startsWith('OVER') ? 'over' : 'ok'}`}>
                              {line.status}
                            </span>
                          </td>
                          {isDraft && (
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <button type="button" className="df-icon-btn" style={{ border: 'none' }} onClick={() => setEditingLine(line)} aria-label="Edit line">
                                <Pencil size={14} />
                              </button>
                              <button type="button" className="df-icon-btn" style={{ border: 'none' }} onClick={() => handleDeleteLine(line.id)} aria-label="Remove line">
                                <Trash2 size={14} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {quotation.lines.length === 0 && (
                        <tr>
                          <td colSpan={isDraft ? 7 : 6} className="df-text-muted" style={{ textAlign: 'center', padding: 24 }}>
                            No products added yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div style={{ padding: '4px 20px 20px' }} />
              </Card>

              {upsell.length > 0 && (
                <Card>
                  <div className="df-card-header">
                    <div>
                      <div className="df-card-title">Upsell &amp; Cross-Sell Suggestions</div>
                      <div className="df-card-subtitle">Margin-qualified add-ons based on what's already in the cart</div>
                    </div>
                    <Sparkles size={18} style={{ color: 'var(--accent-violet-500)' }} />
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                    {upsell.map((s) => (
                      <div key={s.productId} style={{ flex: '1 1 200px', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14, background: 'var(--bg-surface)' }}>
                        <div className="df-flex-between">
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{s.name}</div>
                          {s.isPromoted && <Badge variant="violet">Promo</Badge>}
                        </div>
                        <div className="df-text-sm" style={{ color: 'var(--color-success-600)', fontWeight: 600, margin: '6px 0 10px' }}>
                          Margin +${s.marginAmount.toLocaleString()}
                        </div>
                        {isDraft && (
                          <button type="button" className="df-btn df-btn-outline df-btn-sm" style={{ width: '100%' }} onClick={() => handleAddUpsell(s.productId)}>
                            <Plus size={13} /> Add to Quote
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              <Link to={`/quotations/${id}/negotiation`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Card style={{ cursor: 'pointer' }}>
                  <div className="df-flex-between">
                    <div className="df-row-gap-12">
                      <MessageSquare size={18} className="df-text-muted" />
                      <div>
                        <div className="df-card-title">Negotiation Chat</div>
                        <div className="df-card-subtitle">
                          {quotation.negotiationThread.length === 0
                            ? 'No messages yet'
                            : `${quotation.negotiationThread.length} message${quotation.negotiationThread.length === 1 ? '' : 's'} · last from ${quotation.negotiationThread[quotation.negotiationThread.length - 1].fromName}`}
                        </div>
                      </div>
                    </div>
                    <div className="df-row-gap-8">
                      {quotation.negotiationThread.some((m) => m.from === 'CUSTOMER' && m.status === 'PENDING') && (
                        <Badge variant="warning" dot>Awaiting your reply</Badge>
                      )}
                      <ChevronRight size={16} className="df-text-muted" />
                    </div>
                  </div>
                </Card>
              </Link>
            </div>

            <div className="df-split-side" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <Card>
                <div className="df-card-title df-mt-8" style={{ marginBottom: 14 }}>Summary</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                  <div className="df-flex-between"><span className="df-text-muted">Customer</span><span style={{ fontWeight: 600 }}>{quotation.customer.name}</span></div>
                  <div className="df-flex-between"><span className="df-text-muted">Tier</span><Badge variant="primary">{quotation.customer.tier}</Badge></div>
                  <div className="df-flex-between"><span className="df-text-muted">Rep</span><span>{quotation.rep?.name ?? '—'}</span></div>
                  <div className="df-flex-between"><span className="df-text-muted">Lines</span><span>{quotation.lines.length}</span></div>
                  <div className="df-flex-between" style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                    <span className="df-text-muted">Total</span>
                    <span style={{ fontWeight: 800, fontSize: 16 }}>
                      ${quotation.lines.reduce((s, l) => s + l.lineTotal, 0).toLocaleString()}
                    </span>
                  </div>
                  {quotation.lines.some((l) => l.lineType === 'RECURRING') && (
                    <div className="df-text-sm df-text-muted">Recurring lines count for one month.</div>
                  )}
                  {quotation.expiresAt && (
                    <div className="df-flex-between"><span className="df-text-muted">Expires</span><span>{formatDate(quotation.expiresAt)}</span></div>
                  )}
                  {quotation.confirmationDeadline && (
                    <div className="df-flex-between"><span className="df-text-muted">Confirm by</span><span>{formatDate(quotation.confirmationDeadline)}</span></div>
                  )}
                  {quotation.promisedDeliveryDate && (
                    <div className="df-flex-between"><span className="df-text-muted">Promised delivery</span><span>{formatDate(quotation.promisedDeliveryDate)}</span></div>
                  )}
                  {quotation.blendedRiskScore != null && (
                    <div className="df-flex-between">
                      <span className="df-text-muted">Blended Risk Score</span>
                      <span style={{ fontWeight: 700 }}>{Number(quotation.blendedRiskScore).toFixed(1)}</span>
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>

      <EditLineModal
        line={editingLine}
        quotationId={id}
        onClose={() => setEditingLine(null)}
        onSaved={() => { setEditingLine(null); load(); }}
      />

      {quotation && (
        <AddLineModal
          open={addLineOpen}
          onClose={() => setAddLineOpen(false)}
          quotationId={id}
          customerTier={quotation.customer.tier}
          discountLimits={discountLimits}
          onAdded={() => { setAddLineOpen(false); load(); }}
        />
      )}
    </>
  );
}
