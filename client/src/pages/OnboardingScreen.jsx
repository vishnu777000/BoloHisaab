import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, MapPin, IndianRupee } from 'lucide-react';
import Input from '../components/common/Input';
import Button from '../components/common/Button';
import authService from '../services/authService';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function OnboardingScreen() {
  const navigate = useNavigate();
  const { updateUser } = useAuth();
  const { showToast } = useApp();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    work_type: 'Construction',
    location: '',
    default_daily_wage: '600',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const updated = await authService.updateProfile({
        work_type: form.work_type,
        location: form.location,
        default_daily_wage: Number(form.default_daily_wage || 0),
      });
      updateUser(updated);
      showToast('Profile setup complete!', 'success');
      navigate('/home', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Could not save profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-white flex flex-col justify-between p-6 shadow-sm">
        <div className="pt-6">
          <h1 className="text-2xl font-bold text-text-primary">Work Details</h1>
          <p className="text-sm text-text-secondary mt-1 mb-6">
            Help us personalize your wage ledger (optional)
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Type of Work"
              icon={Briefcase}
              placeholder="e.g. Construction, Masonry, Agriculture"
              value={form.work_type}
              onChange={(e) => setForm((p) => ({ ...p, work_type: e.target.value }))}
            />
            <Input
              label="Location / City"
              icon={MapPin}
              placeholder="e.g. Hyderabad"
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
            />
            <Input
              label="Default Daily Wage (₹)"
              type="number"
              icon={IndianRupee}
              placeholder="600"
              value={form.default_daily_wage}
              onChange={(e) => setForm((p) => ({ ...p, default_daily_wage: e.target.value }))}
            />

            <div className="pt-4 space-y-3">
              <Button type="submit" size="lg" fullWidth loading={loading}>
                Save & Continue
              </Button>
              <Button
                type="button"
                variant="ghost"
                fullWidth
                onClick={() => navigate('/home', { replace: true })}
              >
                Skip for now
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
