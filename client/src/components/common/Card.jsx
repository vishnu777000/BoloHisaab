import React from 'react';

export default function Card({
  children,
  className = '',
  onClick,
  padding = 'p-4',
  ...props
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-surface-card rounded-card shadow-card border border-gray-100 ${padding} ${
        onClick ? 'cursor-pointer hover:shadow-card-hover transition-shadow active:scale-[0.99]' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
