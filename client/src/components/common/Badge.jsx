import React from 'react';

const BADGE_STYLES = {
  paid: 'bg-primary-50 text-primary-800 border-primary-200',
  acknowledged: 'bg-primary-50 text-primary-800 border-primary-200',
  confirmed: 'bg-primary-50 text-primary-800 border-primary-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  partial: 'bg-orange-50 text-orange-700 border-orange-200',
  disputed: 'bg-red-50 text-red-700 border-red-200',
  worker_reported: 'bg-gray-100 text-text-secondary border-gray-200',
  employer_confirmed: 'bg-primary-50 text-primary-800 border-primary-200',
  synced: 'bg-primary-50 text-primary-800 border-primary-200',
  local: 'bg-blue-50 text-blue-700 border-blue-200',
};

export default function Badge({ children, variant = 'pending', className = '', icon: Icon }) {
  const style = BADGE_STYLES[variant] || BADGE_STYLES.worker_reported;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-pill text-xs font-semibold border ${style} ${className}`}
    >
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {children}
    </span>
  );
}
