import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { User, Phone, Lock } from 'lucide-react';
import Input from '../components/common/Input';
import Button from '../components/common/Button';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function RegisterScreen() {
  const navigate = useNavigate();
  const { register, isLoading } = useAuth();
  const { language, showToast } = useApp();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await register({
        ...form,
        preferred_language: language,
      });
      showToast('Account created!', 'success');
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(err?.message || 'Registration failed');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-white flex flex-col justify-between p-6 shadow-sm">
        <div className="pt-6">
          <div className="flex flex-col items-center text-center mb-8">
            <img src="/logo.png" alt="BoloHisaab" className="w-28 h-auto mb-3" />
            <h1 className="text-2xl font-bold text-text-primary">Create Account</h1>
            <p className="text-sm text-text-secondary mt-1">
              Start tracking your work and wages
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Your Name"
              type="text"
              icon={User}
              placeholder="e.g. Ramesh"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <Input
              label="Mobile Number"
              type="tel"
              icon={Phone}
              placeholder="10-digit mobile number"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              required
            />
            <Input
              label="Create PIN / Password"
              type="password"
              icon={Lock}
              placeholder="Minimum 6 characters"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              minLength={6}
              required
            />

            <Button type="submit" size="lg" fullWidth loading={isLoading}>
              Create Account
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-text-secondary pt-6">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-primary-700 hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
