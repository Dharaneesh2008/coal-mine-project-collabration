import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import AnimatedNumber from './AnimatedNumber';
import TiltSurface from './TiltSurface';
import { DURATION, EASE } from '../utils/motion';

const VALUE_TONE = {
  critical: 'text-[#DC2626]',
  warning: 'text-[#D97706]',
  success: 'text-[#15803D]',
  info: 'text-[#09090B]',
  cyan: 'text-[#09090B]',
  neutral: 'text-[#09090B]',
};

const ICON_BG_TONE = {
  critical: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
  warning: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
  success: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  cyan: 'bg-[#ECFEFF] text-[#0891B2] border-[#A5F3FC]',
  neutral: 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]',
};

const SPARK_COLOR = {
  critical: '#DC2626',
  warning: '#D97706',
  success: '#16A34A',
  info: '#2563EB',
  cyan: '#0891B2',
  neutral: '#71717A',
};

const DOT_TONE = {
  critical: 'bg-[#DC2626]',
  warning: 'bg-[#D97706]',
  success: 'bg-[#16A34A]',
};

export default function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'neutral',
  stale = false,
  onClick,
}) {
  const valCls = stale ? 'text-[#71717A]' : VALUE_TONE[tone] || VALUE_TONE.neutral;
  const iconCls = stale ? ICON_BG_TONE.neutral : ICON_BG_TONE[tone] || ICON_BG_TONE.neutral;
  const sparkCol = stale ? '#A1A1AA' : SPARK_COLOR[tone] || '#71717A';
  const dotCls = stale ? 'bg-[#A1A1AA]' : DOT_TONE[tone];
  const isInteractive = Boolean(onClick);

  return (
    <TiltSurface
      maxTilt={5}
      onClick={onClick}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`mono-card mac-spotlight-card px-4 py-4 flex flex-col justify-between min-h-[116px] overflow-hidden transition-colors ${
        stale ? 'opacity-80 border-dashed' : ''
      } ${isInteractive ? 'cursor-pointer hover:border-[#A1A1AA] hover:shadow-xl group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]' : ''}`}
    >
      {/* Subtle animated SVG telemetry wave in card background */}
      <svg
        aria-hidden="true"
        viewBox="0 0 180 42"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 right-0 w-36 h-10 opacity-[0.14]"
      >
        <motion.path
          d="M0 32 Q 25 18, 45 26 T 90 18 T 135 24 T 180 10"
          fill="none"
          stroke={sparkCol}
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.0, ease: EASE.mac }}
        />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#52525B] flex items-center gap-1.5 truncate">
          {dotCls && (
            <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
              {!stale && tone === 'critical' && (
                <span className="absolute inset-0 rounded-full bg-[#DC2626] sm-ripple-ring" />
              )}
              <span
                className={`relative h-1.5 w-1.5 rounded-full ${dotCls} ${
                  !stale && tone === 'critical' ? 'sm-pulse-safe' : ''
                }`}
              />
            </span>
          )}
          <span className="truncate">{title}</span>
        </span>
        {Icon && (
          <span className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3 ${iconCls}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      <div className={`relative z-10 text-2xl font-semibold font-mono tabular-nums tracking-tight mt-2 ${valCls}`}>
        <AnimatedNumber value={value} duration={DURATION.counter * 1000} frozen={stale} />
      </div>

      {subtitle && (
        <div className="relative z-10 flex items-center justify-between gap-2 mt-1.5">
          <span className="text-[11px] text-[#71717A] truncate">
            {stale ? `${subtitle} · Stale` : subtitle}
          </span>
          {isInteractive && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] group-hover:text-[#09090B] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          )}
        </div>
      )}
    </TiltSurface>
  );
}
