import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Input from '../components/common/Input';
import Button from '../components/common/Button';
import authService from '../services/authService';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function EditProfilePage() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { showToast } = useApp();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || '',
    work_type: user?.work_type || '',
    location: user?.location || '',
    default_daily_wage: user?.default_daily_wage ?? '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const updated = await authService.updateProfile({
        name: form.name,
        work_type: form.work_type,
        location: form.location,
        default_daily_wage: Number(form.default_daily_wage || 0),
      });
      updateUser(updated);
      showToast('Profile updated!', 'success');
      navigate(-1);
    } catch (err) {
      showToast(err?.message || 'Could not update profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="My Profile" showBack />
      <div className="p-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Full Name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            required
          />
          <Input label="Mobile Number" value={user?.phone || ''} disabled />
          <Input
            label="Type of Work"
            placeholder="Construction, Masonry, Agriculture"
            value={form.work_type}
            onChange={(e) => setForm((p) => ({ ...p, work_type: e.target.value }))}
          />
          <Input
            label="Location"
            placeholder="Hyderabad"
            value={form.location}
            onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
          />
          <Input
            label="Default Daily Wage (₹)"
            type="number"
            min="0"
            value={form.default_daily_wage}
            onChange={(e) => setForm((p) => ({ ...p, default_daily_wage: e.target.value }))}
          />
          <Button type="submit" fullWidth loading={loading}>
            Save Profile
          </Button>
        </form>
      </div>
    </PageContainer>
  );
}
