import React from 'react';

export default function LiveStatusIndicator({ connected, mode = 'SIMULATION', compact = false }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
          connected
            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
            : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            connected ? 'bg-[#16A34A] sm-pulse-safe' : 'bg-[#D97706]'
          }`}
        />
        {!compact && <span>{connected ? 'Live Stream' : 'Frozen / Reconnecting'}</span>}
      </span>

      <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-[#09090B] border border-[#27272A] text-white">
        {mode === 'HARDWARE' ? 'HARDWARE / WOKWI' : `${mode} MODE`}
      </span>
    </div>
  );
}
