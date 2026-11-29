import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic } from 'lucide-react';

export default function VoiceButton({ label = 'Record Work (Speak)', variant = 'inline' }) {
  const navigate = useNavigate();

  if (variant === 'floating') {
    return (
      <button
        onClick={() => navigate('/voice')}
        className="fixed bottom-20 right-4 z-30 w-14 h-14 rounded-full bg-primary-600 hover:bg-primary-700 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
        aria-label="Open Voice Assistant"
      >
        <Mic className="w-6 h-6" />
      </button>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <button
        onClick={() => navigate('/voice')}
        className="w-16 h-16 rounded-full bg-gradient-to-b from-primary-500 to-primary-700 text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-transform active:scale-95 ring-4 ring-primary-100"
        aria-label={label}
      >
        <Mic className="w-7 h-7" />
      </button>
      <span className="text-sm font-semibold text-text-primary">{label}</span>
    </div>
  );
}
