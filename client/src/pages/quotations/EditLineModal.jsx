import React, { useEffect, useState } from 'react';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import quotationService from '../../services/quotation.service';

export default function EditLineModal({ line, quotationId, onClose, onSaved }) {
  const [quantity, setQuantity] = useState(1);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!line) return;
    setQuantity(line.quantity);
    setDiscountPercent(Number(line.discountPercent));
    setError(null);
  }, [line]);

  const submit = async (e) => {
    e.preventDefault();
    if (!Number.isInteger(Number(quantity)) || Number(quantity) < 1) {
      setError('Quantity must be a whole number of at least 1.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await quotationService.updateLine(quotationId, line.id, {
        quantity: Number(quantity),
        discountPercent: Number(discountPercent),
      });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || err.friendlyMessage || 'Could not update that line.');
    } finally {
      setSubmitting(false);
    }
  };

  const overBy = line ? Number(discountPercent) - Number(line.limit) : 0;

  return (
    <Modal open={!!line} onClose={onClose} title={`Edit ${line?.product.name ?? 'line'}`}>
      <form onSubmit={submit}>
        {error && <div className="df-error-text" style={{ marginBottom: 12 }}>{error}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Input id="edit-line-quantity" label="Quantity" type="number" min={1} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <Input
            id="edit-line-discount"
            label="Discount %"
            type="number" min={0} max={100} step="any"
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
            helperText={line ? `Limit for this line: ${line.limit}%` : undefined}
            error={overBy > 0 ? `Over limit by ${Number(overBy.toFixed(2))}pt — may need approval` : undefined}
          />
        </div>
        <Button type="submit" variant="primary" fullWidth loading={submitting} className="df-mt-8">Save Changes</Button>
      </form>
    </Modal>
  );
}
