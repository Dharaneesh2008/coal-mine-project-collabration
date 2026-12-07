import React from 'react';
import { ArrowUpRight } from 'lucide-react';

const TONE_MAP = {
  critical: {
    value: 'text-[#DC2626]',
    iconWrap: 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]',
    accent: 'border-t-2 border-t-[#DC2626]',
  },
  warning: {
    value: 'text-[#D97706]',
    iconWrap: 'bg-[#FFFBEB] border-[#FDE68A] text-[#D97706]',
    accent: 'border-t-2 border-t-[#D97706]',
  },
  success: {
    value: 'text-[#15803D]',
    iconWrap: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]',
    accent: 'border-t-2 border-t-[#16A34A]',
  },
  info: {
    value: 'text-[#09090B]',
    iconWrap: 'bg-[#18181B] border-[#18181B] text-white',
    accent: 'border-t-2 border-t-[#18181B]',
  },
  cyan: {
    value: 'text-[#09090B]',
    iconWrap: 'bg-[#ECFEFF] border-[#A5F3FC] text-[#0E7490]',
    accent: 'border-t-2 border-t-[#0891B2]',
  },
  neutral: {
    value: 'text-[#09090B]',
    iconWrap: 'bg-[#FAFAFA] border-[#E4E4E7] text-[#18181B]',
    accent: 'border-t-2 border-t-[#E4E4E7]',
  },
};

export default function MetricCard({ title, value, subtitle, icon: Icon, tone = 'neutral', onClick }) {
  const styles = TONE_MAP[tone] || TONE_MAP.neutral;

  return (
    <div
      onClick={onClick}
      className={`mono-card p-4 sm:p-5 flex flex-col justify-between min-h-[120px] transition-all duration-150 ${styles.accent} ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#A1A1AA] hover:shadow-md group' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[12.5px] font-medium text-[#52525B] leading-snug">{title}</span>
        {Icon && (
          <div className={`p-2 rounded-lg border shrink-0 transition-transform ${styles.iconWrap} ${onClick ? 'group-hover:scale-105' : ''}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className={`text-2xl font-semibold font-mono tabular-nums tracking-tight mt-2.5 ${styles.value}`}>
        {value}
      </div>
      {subtitle && (
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <span className="text-[11.5px] text-[#71717A] truncate">{subtitle}</span>
          {onClick && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] group-hover:text-[#09090B] shrink-0 transition-colors" />
          )}
        </div>
      )}
    </div>
  );
}
