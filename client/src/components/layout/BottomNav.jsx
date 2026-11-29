import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, BookOpen, BarChart3, Wallet, User } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

const NAV_ITEMS = [
  { path: '/home', labelKey: 'home', fallback: 'Home', icon: Home },
  { path: '/ledger', labelKey: 'ledger', fallback: 'Ledger', icon: BookOpen },
  { path: '/reports', labelKey: 'reports', fallback: 'Reports', icon: BarChart3 },
  { path: '/payments', labelKey: 'payments', fallback: 'Payments', icon: Wallet },
  { path: '/profile', labelKey: 'profile', fallback: 'Profile', icon: User },
];

export default function BottomNav() {
  const { t } = useTranslation();

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white border-t border-gray-200 shadow-nav z-40">
      <div className="flex items-center justify-around h-16 px-1">
        {NAV_ITEMS.map(({ path, labelKey, fallback, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'text-primary-800'
                  : 'text-text-muted hover:text-text-secondary'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div
                  className={`p-1 rounded-xl transition-colors ${
                    isActive ? 'bg-primary-50 text-primary-800' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.8} />
                </div>
                <span className={`mt-0.5 text-[11px] ${isActive ? 'font-bold' : ''}`}>
                  {t(labelKey) !== labelKey ? t(labelKey) : fallback}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
