import React from 'react';

export default function Avatar({ name = 'W', src, size = 'md', className = '' }) {
  const sizes = {
    sm: 'w-9 h-9 text-sm',
    md: 'w-12 h-12 text-lg',
    lg: 'w-16 h-16 text-2xl',
  };

  const initial = (name || 'W').trim().charAt(0).toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`rounded-full object-cover border border-primary-100 ${sizes[size] || sizes.md} ${className}`}
      />
    );
  }

  return (
    <div
      className={`rounded-full bg-primary-100 text-primary-800 font-bold flex items-center justify-center shrink-0 ${sizes[size] || sizes.md} ${className}`}
    >
      {initial}
    </div>
  );
}
