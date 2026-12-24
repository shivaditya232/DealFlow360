import React from 'react';
import { WifiOff } from 'lucide-react';
import useOnlineStatus from '../../hooks/useOnlineStatus';

export default function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div className="df-offline-banner" role="alert" aria-live="assertive">
      <WifiOff size={14} aria-hidden="true" />
      <span>You're offline — changes won't save until your connection returns.</span>
    </div>
  );
}
