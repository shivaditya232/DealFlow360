import React from 'react';
import { describeProposal, PROPOSAL_STATUS } from '../utils/quotation';

/** One message in a negotiation thread; used by the rep and the customer chat. */
export default function NegotiationMessage({ message, lines }) {
  const request = describeProposal(message, lines);
  return (
    <div className={`df-msg ${message.from === 'CUSTOMER' ? 'customer' : 'rep'}`}>
      {message.message && <div>{message.message}</div>}
      {request && (
        <div style={{ fontSize: 12, marginTop: message.message ? 4 : 0, fontWeight: 600 }}>Proposed: {request}</div>
      )}
      <div className="df-msg-meta">
        {message.fromName} · {new Date(message.createdAt).toLocaleString()} · {PROPOSAL_STATUS[message.status] ?? message.status}
      </div>
    </div>
  );
}
