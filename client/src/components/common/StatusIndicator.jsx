import React from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export default function StatusIndicator({ isOnline = true, pendingCount = 0, onSync }) {
  if (!isOnline) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
        <WifiOff className="w-3.5 h-3.5" />
        <span>Offline{pendingCount > 0 ? ` (${pendingCount} queued)` : ''}</span>
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <button
        onClick={onSync}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium hover:bg-blue-100"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        <span>Syncing {pendingCount}...</span>
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 text-xs text-primary-700 font-medium">
      <Wifi className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Synced</span>
    </div>
  );
}
