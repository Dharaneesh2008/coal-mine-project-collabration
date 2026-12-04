import React from 'react';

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
    value: 'text-[#16A34A]',
    iconWrap: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#16A34A]',
    accent: 'border-t-2 border-t-[#16A34A]',
  },
  info: {
    value: 'text-[#0F172A]',
    iconWrap: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#2563EB]',
    accent: 'border-t-2 border-t-[#2563EB]',
  },
  cyan: {
    value: 'text-[#0F172A]',
    iconWrap: 'bg-[#ECFEFF] border-[#A5F3FC] text-[#0891B2]',
    accent: 'border-t-2 border-t-[#0891B2]',
  },
  neutral: {
    value: 'text-[#0F172A]',
    iconWrap: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]',
    accent: 'border-t-2 border-t-[#CBD5E1]',
  },
};

export default function MetricCard({ title, value, subtitle, icon: Icon, tone = 'neutral', onClick }) {
  const styles = TONE_MAP[tone] || TONE_MAP.neutral;

  return (
    <div
      onClick={onClick}
      className={`mono-card p-5 flex flex-col justify-between min-h-[122px] transition-all duration-150 ${styles.accent} ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#CBD5E1] hover:shadow-md' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-[#475569] leading-snug">{title}</span>
        {Icon && (
          <div className={`p-2 rounded-lg border shrink-0 ${styles.iconWrap}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className={`text-2xl font-semibold font-mono tabular-nums tracking-tight mt-2.5 ${styles.value}`}>
        {value}
      </div>
      {subtitle && <div className="text-xs text-[#64748B] mt-1.5 truncate">{subtitle}</div>}
    </div>
  );
}
