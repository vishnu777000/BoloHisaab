import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, Calculator, TrendingUp, ArrowRight, Sparkles } from 'lucide-react';
import Button from '../components/common/Button';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function WelcomeScreen() {
  const navigate = useNavigate();
  const { loginAsDemo, isLoading } = useAuth();
  const { showToast } = useApp();

  const handleDemo = async () => {
    try {
      await loginAsDemo();
      showToast('Logged in as Demo Worker (Ramesh)', 'success');
      navigate('/home', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Could not start demo mode', 'error');
    }
  };

  const features = [
    { icon: Mic, text: 'Speak, don\'t type — record work in your language' },
    { icon: Calculator, text: 'Auto wage & pending balance calculation' },
    { icon: TrendingUp, text: 'See your daily, weekly & monthly earnings' },
  ];

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-white flex flex-col justify-between p-6 shadow-sm">
        <div className="pt-4 flex flex-col items-center text-center">
          <img src="/logo.png" alt="BoloHisaab" className="w-40 h-auto mb-6" />

          <h1 className="text-2xl font-bold text-text-primary leading-snug mb-6">
            Keep track of your work, wages and payments with your voice.
          </h1>

          <div className="w-full space-y-4 text-left">
            {features.map(({ icon: Icon, text }) => (
              <div
                key={text}
                className="flex items-center gap-3.5 p-3 rounded-card bg-surface-bg border border-gray-100"
              >
                <div className="w-10 h-10 rounded-full bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-text-primary">{text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-6">
          <div className="p-3 rounded-xl bg-primary-50/70 border border-primary-100 text-xs text-primary-900">
            <strong>Microphone Note:</strong> BoloHisaab uses your microphone only when you tap to speak. You can always type manually if you prefer.
          </div>

          <Button
            size="lg"
            fullWidth
            onClick={() => navigate('/language')}
            className="justify-between"
          >
            <span>Get Started</span>
            <ArrowRight className="w-5 h-5" />
          </Button>

          <Button
            variant="secondary"
            size="md"
            fullWidth
            icon={Sparkles}
            loading={isLoading}
            onClick={handleDemo}
          >
            Try Demo Mode (Ramesh)
          </Button>
        </div>
      </div>
    </div>
  );
}
