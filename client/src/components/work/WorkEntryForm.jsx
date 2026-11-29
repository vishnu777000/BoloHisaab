import React, { useState, useEffect } from 'react';
import Input from '../common/Input';
import Button from '../common/Button';
import Card from '../common/Card';
import { formatCurrency } from '../../utils/formatters';

function calculateHours(start, end, breakMins = 0) {
  if (!start || !end) return 8;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (isNaN(sh) || isNaN(eh)) return 8;
  let diff = eh * 60 + em - (sh * 60 + sm) - Number(breakMins || 0);
  if (diff < 0) diff += 24 * 60;
  return Math.max(0.5, Math.round((diff / 60) * 10) / 10);
}

export default function WorkEntryForm({
  initialData = {},
  employers = [],
  onSubmit,
  onDelete,
  submitLabel = 'Save Changes',
  loading = false,
}) {
  const today = new Date().toISOString().split('T')[0];

  const [form, setForm] = useState({
    work_date: initialData.work_date || today,
    employer_id: initialData.employer_id || '',
    start_time: initialData.start_time || '08:00',
    end_time: initialData.end_time || '17:00',
    break_duration: initialData.break_duration ?? 60,
    agreed_wage: initialData.agreed_wage ?? '',
    amount_received: initialData.amount_received ?? initialData.paid_amount ?? 0,
    notes: initialData.notes || '',
  });

  useEffect(() => {
    if (initialData && initialData.id) {
      setForm({
        work_date: initialData.work_date || today,
        employer_id: initialData.employer_id || '',
        start_time: initialData.start_time || '08:00',
        end_time: initialData.end_time || '17:00',
        break_duration: initialData.break_duration ?? 60,
        agreed_wage: initialData.agreed_wage ?? '',
        amount_received: initialData.amount_received ?? initialData.paid_amount ?? 0,
        notes: initialData.notes || '',
      });
    }
  }, [initialData, today]);

  const workingHours = calculateHours(form.start_time, form.end_time, form.break_duration);
  const agreed = Number(form.agreed_wage || 0);
  const received = Number(form.amount_received || 0);
  const pending = Math.max(0, agreed - received);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      ...form,
      working_hours: workingHours,
      agreed_wage: Number(form.agreed_wage || 0),
      amount_received: Number(form.amount_received || 0),
      break_duration: Number(form.break_duration || 0),
      employer_id: form.employer_id || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Date"
        type="date"
        value={form.work_date}
        onChange={handleChange('work_date')}
        required
      />

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Start Time"
          type="time"
          value={form.start_time}
          onChange={handleChange('start_time')}
        />
        <Input
          label="End Time"
          type="time"
          value={form.end_time}
          onChange={handleChange('end_time')}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Break (mins)"
          type="number"
          min="0"
          max="240"
          value={form.break_duration}
          onChange={handleChange('break_duration')}
        />
        <div className="flex flex-col justify-end">
          <div className="min-h-[44px] px-3.5 py-2.5 bg-primary-50 border border-primary-100 rounded-input flex items-center justify-between">
            <span className="text-xs text-text-secondary">Hours</span>
            <span className="text-sm font-bold text-primary-800">{workingHours} h</span>
          </div>
        </div>
      </div>

      {employers.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-text-secondary mb-1.5">
            Employer / Contractor
          </label>
          <select
            value={form.employer_id}
            onChange={handleChange('employer_id')}
            className="w-full min-h-[44px] bg-white border border-border rounded-input px-3.5 py-2.5 text-base text-text-primary focus:outline-none focus:border-primary-500"
          >
            <option value="">Select Employer (Optional)</option>
            {employers.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <Input
        label="Agreed Wage (₹)"
        type="number"
        min="0"
        placeholder="600"
        value={form.agreed_wage}
        onChange={handleChange('agreed_wage')}
        required
      />

      <Input
        label="Amount Received (₹)"
        type="number"
        min="0"
        placeholder="400"
        value={form.amount_received}
        onChange={handleChange('amount_received')}
      />

      <Card className="bg-amber-50 border-amber-200" padding="p-3.5">
        <p className="text-xs font-medium text-text-secondary">Pending Amount</p>
        <p className="text-base font-bold text-amber-700 mt-0.5">
          {formatCurrency(pending)}{' '}
          <span className="text-xs font-normal text-text-secondary">
            (calculated automatically)
          </span>
        </p>
      </Card>

      <Input
        label="Notes (Optional)"
        type="text"
        placeholder="Site name or work details"
        value={form.notes}
        onChange={handleChange('notes')}
      />

      <div className={`flex gap-3 pt-2 ${onDelete ? '' : ''}`}>
        {onDelete && (
          <Button type="button" variant="danger" onClick={onDelete} disabled={loading}>
            Delete
          </Button>
        )}
        <Button type="submit" fullWidth loading={loading}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
