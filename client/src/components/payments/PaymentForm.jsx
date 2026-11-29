import React, { useState } from 'react';
import Input from '../common/Input';
import Button from '../common/Button';
import { PAYMENT_METHODS } from '../../utils/constants';

export default function PaymentForm({ employers = [], onSubmit, loading = false }) {
  const today = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({
    amount: '',
    payment_date: today,
    employer_id: '',
    payment_method: 'cash',
    payment_type: 'wage',
    notes: '',
  });

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      ...form,
      amount: Number(form.amount),
      employer_id: form.employer_id || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Amount Received (₹)"
        type="number"
        min="1"
        placeholder="500"
        value={form.amount}
        onChange={handleChange('amount')}
        required
      />

      <Input
        label="Payment Date"
        type="date"
        value={form.payment_date}
        onChange={handleChange('payment_date')}
        required
      />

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

      <div>
        <label className="block text-sm font-medium text-text-secondary mb-1.5">
          Payment Method
        </label>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((m) => (
            <button
              type="button"
              key={m.value}
              onClick={() => setForm((p) => ({ ...p, payment_method: m.value }))}
              className={`py-2.5 px-3 rounded-input border text-sm font-medium transition-colors ${
                form.payment_method === m.value
                  ? 'bg-primary-50 border-primary-500 text-primary-800'
                  : 'bg-white border-border text-text-secondary'
              }`}
            >
              {m.value === 'upi' ? 'UPI' : m.value.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
            </button>
          ))}
        </div>
      </div>

      <Input
        label="Notes (Optional)"
        type="text"
        placeholder="e.g. Weekly settlement"
        value={form.notes}
        onChange={handleChange('notes')}
      />

      <Button type="submit" fullWidth loading={loading}>
        Save Payment
      </Button>
    </form>
  );
}
