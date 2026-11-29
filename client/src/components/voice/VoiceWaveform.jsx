import React from 'react';

export default function VoiceWaveform({ active = false }) {
  const bars = [18, 32, 24, 44, 28, 48, 34, 42, 24, 36, 20];

  return (
    <div className="flex items-center justify-center gap-1.5 h-12" aria-hidden="true">
      {bars.map((height, idx) => (
        <span
          key={idx}
          className={`w-1 rounded-full transition-all duration-300 ${
            active ? 'bg-primary-600 animate-pulse' : 'bg-primary-200'
          }`}
          style={{
            height: active ? `${height}px` : '10px',
            animationDelay: `${idx * 80}ms`,
          }}
        />
      ))}
    </div>
  );
}
