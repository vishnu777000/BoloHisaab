import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Phone, Lock, Sparkles } from 'lucide-react';
import Input from '../components/common/Input';
import Button from '../components/common/Button';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function LoginScreen() {
  const navigate = useNavigate();
  const { login, loginAsDemo, isLoading } = useAuth();
  const { showToast } = useApp();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await login(phone, password);
      showToast('Welcome back!', 'success');
      navigate('/home', { replace: true });
    } catch (err) {
      setError(err?.message || 'Invalid phone number or password');
    }
  };

  const handleDemo = async () => {
    setError('');
    try {
      await loginAsDemo();
      showToast('Logged in to Demo Account (Ramesh)', 'success');
      navigate('/home', { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not start demo');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-white flex flex-col justify-between p-6 shadow-sm">
        <div className="pt-6">
          <div className="flex flex-col items-center text-center mb-8">
            <img src="/logo.png" alt="BoloHisaab" className="w-32 h-auto mb-3" />
            <h1 className="text-2xl font-bold text-text-primary">Welcome Back</h1>
            <p className="text-sm text-text-secondary mt-1">
              Sign in with your mobile number
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Mobile Number"
              type="tel"
              icon={Phone}
              placeholder="9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <Input
              label="PIN / Password"
              type="password"
              icon={Lock}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" size="lg" fullWidth loading={isLoading}>
              Sign In
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-xs text-text-muted font-medium">OR</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <Button
            variant="secondary"
            size="lg"
            fullWidth
            icon={Sparkles}
            loading={isLoading}
            onClick={handleDemo}
          >
            Explore Demo (Ramesh - Telugu)
          </Button>
          <p className="text-center text-xs text-text-muted mt-2">
            Demo credentials: 9999999999 / demo1234
          </p>
        </div>

        <p className="text-center text-sm text-text-secondary pt-6">
          New to BoloHisaab?{' '}
          <Link to="/register" className="font-bold text-primary-700 hover:underline">
            Create Account
          </Link>
        </p>
      </div>
    </div>
  );
}
