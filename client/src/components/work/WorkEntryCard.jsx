import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock } from 'lucide-react';
import Card from '../common/Card';
import { formatCurrency, formatDate, formatTimeRange } from '../../utils/formatters';

export default function WorkEntryCard({ entry }) {
  const navigate = useNavigate();

  const agreed = Number(entry.agreed_wage || 0);
  const received = Number(entry.amount_received ?? entry.paid_amount ?? 0);
  const pending = Math.max(0, entry.pending_amount ?? agreed - received);
  const isPaid = pending === 0 || entry.status === 'paid';

  return (
    <Card
      onClick={() => navigate(`/ledger/${entry.id}`)}
      padding="p-3.5"
      className="flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
          <Calendar className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-text-primary truncate">
            {formatDate(entry.work_date)}
          </p>
          <p className="text-xs text-text-secondary truncate">
            {entry.start_time && entry.end_time
              ? `${formatTimeRange(entry.start_time, entry.end_time)} (${entry.working_hours || 8} h)`
              : `${entry.working_hours || 8} hours`}
            {entry.employer_name ? ` • ${entry.employer_name}` : ''}
          </p>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className="text-base font-bold text-text-primary">{formatCurrency(agreed)}</p>
        {isPaid ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> Paid
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
            <Clock className="w-3.5 h-3.5" /> {formatCurrency(pending)} pending
          </span>
        )}
      </div>
    </Card>
  );
}
