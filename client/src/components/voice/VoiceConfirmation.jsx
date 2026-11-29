import React from 'react';
import { Calendar, Clock, IndianRupee, CheckCircle2, Hourglass, Edit3, Check, RotateCcw, X } from 'lucide-react';
import Card from '../common/Card';
import Button from '../common/Button';
import { formatCurrency, formatDateLong, formatTime } from '../../utils/formatters';

export default function VoiceConfirmation({
  parsed,
  onConfirm,
  onEdit,
  onRepeat,
  onCancel,
  saving = false,
}) {
  if (!parsed) return null;

  const entities = parsed.entities || parsed;
  const intent = parsed.intent || 'record_work';

  const agreedWage = Number(entities.agreed_wage || entities.wage || 0);
  const amountReceived = Number(entities.amount_received || entities.received || entities.amount || 0);
  const pendingAmount = Math.max(0, agreedWage - amountReceived);
  const workDate = entities.work_date || entities.date;

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-secondary font-medium">
        I understood this from your voice:
      </p>

      <Card className="space-y-4">
        {intent === 'record_work' && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Date</p>
                <p className="text-sm font-semibold text-text-primary">
                  {workDate ? formatDateLong(workDate) : 'Today'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Working Hours</p>
                <p className="text-sm font-semibold text-text-primary">
                  {entities.start_time && entities.end_time
                    ? `${formatTime(entities.start_time)} - ${formatTime(entities.end_time)} (${entities.working_hours || 8} hours)`
                    : `${entities.working_hours || 8} hours`}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Agreed Wage</p>
                <p className="text-base font-bold text-text-primary">
                  {formatCurrency(agreedWage)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Amount Received</p>
                <p className="text-base font-bold text-primary-800">
                  {formatCurrency(amountReceived)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-700 flex items-center justify-center shrink-0">
                <Hourglass className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Pending Amount</p>
                <p className="text-base font-bold text-orange-700">
                  {formatCurrency(pendingAmount)}
                </p>
              </div>
            </div>
          </>
        )}

        {intent === 'record_payment' && (
          <>
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Payment Received</p>
                <p className="text-lg font-bold text-primary-800">
                  {formatCurrency(amountReceived)}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-text-muted">Date</p>
                <p className="text-sm font-semibold text-text-primary">
                  {entities.payment_date ? formatDateLong(entities.payment_date) : 'Today'}
                </p>
              </div>
            </div>
          </>
        )}

        {intent === 'record_advance' && (
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-text-muted">Advance Amount</p>
              <p className="text-lg font-bold text-amber-700">
                {formatCurrency(entities.amount || 0)}
              </p>
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" icon={Edit3} onClick={onEdit} disabled={saving}>
          Edit
        </Button>
        <Button variant="primary" icon={Check} onClick={onConfirm} loading={saving}>
          Confirm & Save
        </Button>
      </div>

      <div className="flex justify-center gap-6 pt-1">
        <button
          onClick={onRepeat}
          className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary font-medium"
        >
          <RotateCcw className="w-4 h-4" /> Repeat
        </button>
        <button
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm text-red-600 hover:text-red-700 font-medium"
        >
          <X className="w-4 h-4" /> Cancel
        </button>
      </div>
    </div>
  );
}
