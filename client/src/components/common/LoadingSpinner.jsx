import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ fullScreen = false, message = '' }) {
  if (fullScreen) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface-bg gap-3">
        <Loader2 className="w-9 h-9 text-primary-600 animate-spin" />
        {message && <p className="text-sm text-text-secondary font-medium">{message}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-8 gap-2">
      <Loader2 className="w-7 h-7 text-primary-600 animate-spin" />
      {message && <p className="text-sm text-text-secondary">{message}</p>}
    </div>
  );
}
