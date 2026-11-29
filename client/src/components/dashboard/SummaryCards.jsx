import React from 'react';
import { Wallet, ArrowDownToLine, Hourglass, CalendarDays } from 'lucide-react';
import Card from '../common/Card';
import { formatCurrency } from '../../utils/formatters';

export default function SummaryCards({ summary }) {
  const totalEarnings = summary?.total_agreed_earnings ?? summary?.total_earnings ?? 0;
  const totalReceived = summary?.total_payments_received ?? summary?.total_received ?? 0;
  const totalPending =
    summary?.pending_amount ?? summary?.total_pending ?? Math.max(0, totalEarnings - totalReceived);
  const workingDays =
    summary?.total_work_days ?? summary?.total_working_days ?? summary?.working_days ?? 0;

  const items = [
    {
      label: 'Total Earnings',
      value: formatCurrency(totalEarnings),
      icon: Wallet,
      iconBg: 'bg-primary-50 text-primary-700',
      valueColor: 'text-text-primary',
    },
    {
      label: 'Received',
      value: formatCurrency(totalReceived),
      icon: ArrowDownToLine,
      iconBg: 'bg-primary-50 text-primary-700',
      valueColor: 'text-primary-800',
    },
    {
      label: 'Pending',
      value: formatCurrency(totalPending),
      icon: Hourglass,
      iconBg: 'bg-amber-50 text-amber-700',
      valueColor: 'text-amber-700',
    },
    {
      label: 'Working Days',
      value: String(workingDays),
      icon: CalendarDays,
      iconBg: 'bg-primary-50 text-primary-700',
      valueColor: 'text-text-primary',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} padding="p-3.5" className="flex flex-col gap-2">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.iconBg}`}>
              <Icon className="w-4 h-4" />
            </div>
            <div>
              <p className={`text-xl font-bold leading-tight ${item.valueColor}`}>
                {item.value}
              </p>
              <p className="text-xs text-text-secondary mt-0.5">{item.label}</p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
