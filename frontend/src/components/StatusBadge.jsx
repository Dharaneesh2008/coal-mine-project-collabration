import React from 'react';

const STYLES = {
  NORMAL: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  NOMINAL: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  ONLINE: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  RESOLVED: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  ON: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  INSIDE_MINE: 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
  BOOST: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  WARNING: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  ACKNOWLEDGED: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  INTERMITTENT: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  MALFUNCTION: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  CRITICAL: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  ACTIVE: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  OFFLINE: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  OUTSIDE: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  OFF: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
};

export default function StatusBadge({ status, label, size = 'sm' }) {
  const key = String(status || 'NORMAL').toUpperCase();
  const cls = STYLES[key] || STYLES.OFFLINE;
  const pad = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${pad} ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label || key}
    </span>
  );
}
