import React from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Wallet, Coins, BookOpen } from 'lucide-react';

export default function QuickActions() {
  const navigate = useNavigate();

  const actions = [
    { label: 'Add Work', icon: PlusCircle, to: '/work/add', color: 'bg-primary-50 text-primary-700' },
    { label: 'Add Payment', icon: Wallet, to: '/payments/add', color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Advance', icon: Coins, to: '/advances', color: 'bg-amber-50 text-amber-700' },
    { label: 'Ledger', icon: BookOpen, to: '/ledger', color: 'bg-blue-50 text-blue-700' },
  ];

  return (
    <div className="grid grid-cols-4 gap-2">
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.to}
            onClick={() => navigate(action.to)}
            className="flex flex-col items-center gap-1.5 p-2.5 bg-white rounded-card border border-gray-100 shadow-sm hover:bg-gray-50 active:scale-95 transition-all"
          >
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${action.color}`}>
              <Icon className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-semibold text-text-primary text-center leading-tight">
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
