import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import Button from '../components/common/Button';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import authService from '../services/authService';

const LANGUAGE_OPTIONS = [
  { code: 'te', badge: 'తె', native: 'తెలుగు', english: 'Telugu' },
  { code: 'hi', badge: 'अ', native: 'हिन्दी', english: 'Hindi' },
  { code: 'en', badge: 'A', native: 'English', english: 'English' },
];

export default function LanguageSelection() {
  const navigate = useNavigate();
  const { language, setLanguage, showToast } = useApp();
  const { isAuthenticated, updateUser } = useAuth();

  const handleContinue = async () => {
    if (isAuthenticated) {
      try {
        await authService.updateLanguage(language);
        updateUser({ preferred_language: language });
        showToast('Language updated', 'success');
      } catch {
        // Still keep local preference
      }
      navigate(-1);
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-white flex flex-col justify-between p-6 shadow-sm">
        <div className="pt-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-text-primary">Choose Your Language</h1>
            <p className="text-sm text-text-secondary mt-1">(మీ భాషను ఎంచుకోండి / अपनी भाषा चुनें)</p>
          </div>

          <div className="space-y-3.5">
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = language === opt.code;
              return (
                <button
                  key={opt.code}
                  onClick={() => setLanguage(opt.code)}
                  className={`w-full flex items-center justify-between p-4 rounded-card border-2 transition-all text-left ${
                    selected
                      ? 'border-primary-500 bg-primary-50/60 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center font-bold text-lg ${
                        selected
                          ? 'bg-primary-500 text-white'
                          : 'bg-primary-50 text-primary-800'
                      }`}
                    >
                      {opt.badge}
                    </div>
                    <div>
                      <p className="text-base font-bold text-text-primary">{opt.native}</p>
                      <p className="text-xs text-text-secondary">{opt.english}</p>
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                      selected
                        ? 'bg-primary-500 border-primary-500 text-white'
                        : 'border-gray-300'
                    }`}
                  >
                    {selected && <Check className="w-4 h-4" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <Button size="lg" fullWidth onClick={handleContinue}>
          Continue
        </Button>
      </div>
    </div>
  );
}
