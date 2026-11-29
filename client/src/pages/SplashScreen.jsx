import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      if (isAuthenticated) {
        navigate('/home', { replace: true });
      } else {
        navigate('/welcome', { replace: true });
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [isAuthenticated, isLoading, navigate]);

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-gradient-to-b from-white via-white to-primary-50 flex flex-col items-center justify-center p-6 text-center shadow-sm">
        <div className="animate-in fade-in zoom-in-95 duration-500 flex flex-col items-center">
          <img
            src="/logo.png"
            alt="BoloHisaab"
            className="w-56 h-auto object-contain mb-4"
          />
          <div className="mt-6 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary-500 animate-bounce" />
            <span className="w-2 h-2 rounded-full bg-primary-400 animate-bounce [animation-delay:150ms]" />
            <span className="w-2 h-2 rounded-full bg-primary-300 animate-bounce [animation-delay:300ms]" />
          </div>
        </div>
      </div>
    </div>
  );
}
