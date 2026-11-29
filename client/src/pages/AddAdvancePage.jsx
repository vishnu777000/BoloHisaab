import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Input from '../components/common/Input';
import Button from '../components/common/Button';
import advanceService from '../services/advanceService';
import employerService from '../services/employerService';
import { useApp } from '../contexts/AppContext';

export default function AddAdvancePage() {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const today = new Date().toISOString().split('T')[0];

  const [employers, setEmployers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    amount: '',
    advance_date: today,
    employer_id: '',
    purpose: '',
  });

  useEffect(() => {
    employerService
      .getEmployers()
      .then((res) => setEmployers(res?.employers || res || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await advanceService.createAdvance({
        ...form,
        amount: Number(form.amount),
        employer_id: form.employer_id || null,
      });
      showToast('Advance recorded!', 'success');
      navigate('/advances', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Failed to save advance', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Record Advance" showBack />
      <div className="p-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Advance Amount (₹)"
            type="number"
            min="1"
            placeholder="1000"
            value={form.amount}
            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
            required
          />
          <Input
            label="Date"
            type="date"
            value={form.advance_date}
            onChange={(e) => setForm((p) => ({ ...p, advance_date: e.target.value }))}
            required
          />
          {employers.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">
                Employer / Contractor
              </label>
              <select
                value={form.employer_id}
                onChange={(e) => setForm((p) => ({ ...p, employer_id: e.target.value }))}
                className="w-full min-h-[44px] bg-white border border-border rounded-input px-3.5 py-2.5 text-base text-text-primary"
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
            label="Purpose / Notes (Optional)"
            placeholder="e.g. Medical or family expense"
            value={form.purpose}
            onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
          />
          <Button type="submit" fullWidth loading={loading}>
            Save Advance
          </Button>
        </form>
      </div>
    </PageContainer>
  );
}
