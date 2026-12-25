import React from 'react';

export default function ProgressBar({ value = 0, height = 'h-2', trackClass = 'bg-progress-track', label }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      className={`w-full overflow-hidden rounded-full border border-sage-border/80 ${trackClass} ${height}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div
        className="h-full rounded-full bg-progress-fill transition-[width] duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
