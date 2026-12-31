import React from 'react';
import { motion } from 'framer-motion';
import { SPRING } from '../utils/motion';

const STYLES = {
  NORMAL: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  NOMINAL: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  ONLINE: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  RESOLVED: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  ON: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  INSIDE_MINE: 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
  CHECKPOINT: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  VALID: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  BOOST: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  WARNING: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  ON_BREAK: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  DUE_SOON: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  ACKNOWLEDGED: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  INTERMITTENT: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  MALFUNCTION: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  CRITICAL: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  EMERGENCY_EVAC: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  EXPIRED: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  ACTIVE: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  OFFLINE: 'bg-[#F4F4F5] text-[#52525B] border-[#D4D4D8]',
  OUTSIDE: 'bg-[#F4F4F5] text-[#52525B] border-[#D4D4D8]',
  OFF: 'bg-[#F4F4F5] text-[#52525B] border-[#D4D4D8]',
};

const PULSE_KEYS = new Set(['CRITICAL', 'EMERGENCY_EVAC', 'ACTIVE']);
const RIPPLE_KEYS = new Set(['CRITICAL', 'EMERGENCY_EVAC', 'ACTIVE', 'ONLINE']);

export default function StatusBadge({ status, label, size = 'sm' }) {
  const key = String(status || 'NORMAL').toUpperCase();
  const cls = STYLES[key] || STYLES.OFFLINE;
  const pad = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';
  const shouldPulse = PULSE_KEYS.has(key);
  const shouldRipple = RIPPLE_KEYS.has(key);

  return (
    <motion.span
      key={key}
      initial={{ scale: 0.94, opacity: 0.85 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={SPRING.macSnappy}
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors duration-200 ${pad} ${cls}`}
    >
      <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
        {shouldRipple && (
          <span className="absolute inset-0 rounded-full bg-current sm-ripple-ring" />
        )}
        <span className={`relative h-1.5 w-1.5 rounded-full bg-current ${shouldPulse ? 'sm-pulse-safe' : ''}`} />
      </span>
      {label || key}
    </motion.span>
  );
}
