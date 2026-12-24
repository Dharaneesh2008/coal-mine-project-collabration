import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import AnimatedNumber from './AnimatedNumber';
import { DURATION, hoverLift, tapScale } from '../utils/motion';

const VALUE_TONE = {
  critical: 'text-[#DC2626]',
  warning: 'text-[#D97706]',
  success: 'text-[#15803D]',
  info: 'text-[#09090B]',
  cyan: 'text-[#09090B]',
  neutral: 'text-[#09090B]',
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
  const dotCls = stale ? 'bg-[#A1A1AA]' : DOT_TONE[tone];
  const isInteractive = Boolean(onClick);

  return (
    <motion.div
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
      whileHover={isInteractive ? hoverLift : undefined}
      whileTap={isInteractive ? tapScale : undefined}
      className={`mono-card px-4 py-4 flex flex-col justify-between min-h-[108px] transition-colors ${
        stale ? 'opacity-80 border-dashed' : ''
      } ${isInteractive ? 'cursor-pointer hover:border-[#A1A1AA] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#52525B] flex items-center gap-1.5 truncate">
          {dotCls && (
            <span
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotCls} ${
                !stale && tone === 'critical' ? 'sm-pulse-safe' : ''
              }`}
            />
          )}
          <span className="truncate">{title}</span>
        </span>
        {Icon && <Icon className="h-4 w-4 text-[#71717A] shrink-0 group-hover:text-[#09090B] transition-colors" />}
      </div>

      <div className={`text-2xl font-semibold font-mono tabular-nums tracking-tight mt-2 ${valCls}`}>
        <AnimatedNumber value={value} duration={DURATION.counter * 1000} frozen={stale} />
      </div>

      {subtitle && (
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <span className="text-[11px] text-[#71717A] truncate">
            {stale ? `${subtitle} · Stale` : subtitle}
          </span>
          {isInteractive && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] group-hover:text-[#09090B] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          )}
        </div>
      )}
    </motion.div>
  );
}
