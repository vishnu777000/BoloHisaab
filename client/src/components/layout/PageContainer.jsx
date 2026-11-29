import React from 'react';
import BottomNav from './BottomNav';

export default function PageContainer({
  children,
  showNav = true,
  className = '',
  noPadding = false,
}) {
  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div
        className={`w-full max-w-md min-h-screen bg-surface-bg relative flex flex-col shadow-sm ${
          showNav ? 'pb-20' : 'pb-6'
        }`}
      >
        <main className={`flex-1 ${noPadding ? '' : 'px-4 py-4'} ${className}`}>
          {children}
        </main>
        {showNav && <BottomNav />}
      </div>
    </div>
  );
}
