import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function Header({
  title,
  showBack = false,
  onBack,
  rightAction,
  className = '',
}) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  return (
    <header
      className={`sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-gray-100 px-4 h-14 flex items-center justify-between ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {showBack && (
          <button
            onClick={handleBack}
            className="p-2 -ml-2 rounded-full text-text-primary hover:bg-gray-100 active:bg-gray-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <h1 className="text-lg font-bold text-text-primary truncate">{title}</h1>
      </div>
      {rightAction && <div className="flex items-center gap-2 shrink-0">{rightAction}</div>}
    </header>
  );
}
