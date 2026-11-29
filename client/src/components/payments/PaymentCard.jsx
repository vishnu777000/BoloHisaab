import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, CheckCircle2, Clock } from 'lucide-react';
import Card from '../common/Card';
import { formatCurrency, formatDateLong } from '../../utils/formatters';

export default function PaymentCard({ payment }) {
  const navigate = useNavigate();
  const isConfirmed = payment.verification_status === 'employer_confirmed';

  return (
    <Card
      onClick={() => navigate(`/payments/${payment.id}`)}
      padding="p-3.5"
      className="flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
          <Wallet className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-base font-bold text-text-primary">
            {formatCurrency(payment.amount)}
          </p>
          <p className="text-xs text-text-secondary truncate">
            Received on {formatDateLong(payment.payment_date)}
            {payment.employer_name ? ` • ${payment.employer_name}` : ''}
          </p>
        </div>
      </div>

      <div className="shrink-0">
        {isConfirmed ? (
          <CheckCircle2 className="w-5 h-5 text-primary-600" title="Employer confirmed" />
        ) : (
          <Clock className="w-5 h-5 text-amber-500" title="Worker reported" />
        )}
      </div>
    </Card>
  );
}
