import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, ChevronRight } from 'lucide-react';
import Card from '../common/Card';
import { formatCurrency } from '../../utils/formatters';
import { MONTHS_SHORT } from '../../utils/constants';

export default function MonthSummary({ monthEarnings = 0, monthDays = 0 }) {
  const navigate = useNavigate();
  const currentMonth = MONTHS_SHORT[new Date().getMonth()];

  return (
    <Card
      onClick={() => navigate('/reports')}
      className="flex items-center justify-between bg-primary-50/70 border-primary-100"
      padding="p-3.5"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white text-primary-700 flex items-center justify-center shadow-sm">
          <Calendar className="w-5 h-5" />
        </div>
        <div>
          <p className="text-xs font-medium text-text-secondary">
            This Month ({currentMonth})
          </p>
          <p className="text-sm font-bold text-text-primary">
            {formatCurrency(monthEarnings)} earned
          </p>
          <p className="text-xs text-text-secondary">{monthDays} days worked</p>
        </div>
      </div>
      <ChevronRight className="w-5 h-5 text-text-muted" />
    </Card>
  );
}
