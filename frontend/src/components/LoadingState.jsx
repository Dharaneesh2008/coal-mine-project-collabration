import React from 'react';

export default function LoadingState({ rows = 4, label = 'Loading telemetry...' }) {
  return (
    <div className="mono-card p-5 space-y-3">
      <div className="text-xs text-[#475569] font-medium flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#2563EB] animate-pulse" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 rounded-lg bg-[#F8FAFC] animate-pulse border border-[#E2E8F0]" />
        ))}
      </div>
    </div>
  );
}
