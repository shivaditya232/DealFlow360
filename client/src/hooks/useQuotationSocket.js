import { useEffect, useRef } from 'react';
import { getSocket } from '../lib/socket';

const COALESCE_MS = 150;

/**
 * Calls `onUpdate` when a quotation this account may see changes. The server
 * decides who receives what, so there are no rooms to join from here.
 *
 * Pass a quotationId to hear about that quotation only (detail pages), or null
 * for all of them (lists, including quotations that are new to the list).
 * One action can send several events, so bursts are merged into one call; it also
 * fires after a reconnect, because events sent while offline are not replayed.
 */
export default function useQuotationSocket(quotationId, onUpdate) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    const socket = getSocket();
    let timer = null;
    let connectedBefore = socket.connected;

    const notify = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onUpdateRef.current?.(), COALESCE_MS);
    };
    const handleUpdate = (payload) => {
      if (!quotationId || payload?.quotationId === quotationId) notify();
    };
    const handleConnect = () => {
      if (connectedBefore) notify();
      connectedBefore = true;
    };

    socket.on('quotation:update', handleUpdate);
    socket.on('connect', handleConnect);
    if (!socket.connected) socket.connect();

    return () => {
      clearTimeout(timer);
      socket.off('quotation:update', handleUpdate);
      socket.off('connect', handleConnect);
    };
  }, [quotationId]);
}
