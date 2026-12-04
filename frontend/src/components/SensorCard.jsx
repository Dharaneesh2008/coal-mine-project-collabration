import React from 'react';
import StatusBadge from './StatusBadge';
import { THEME } from '../theme/themeConfig';

const CATEGORY_ACCENT = {
  METHANE: '#4F46E5',
  CO: '#E11D48',
  TEMPERATURE: '#EA580C',
  HUMIDITY: '#0891B2',
  DUST: '#7C3AED',
  AIR_QUALITY: '#0D9488',
};

export default function SensorCard({ sensor, selected = false, onClick }) {
  if (!sensor) return null;
  const isHardware = sensor.sourceMode === 'HARDWARE';
  const isAwaiting = sensor.status === 'OFFLINE' || sensor.deviceId === 'AWAITING-WOKWI';
  const critLimit = sensor.thresholds?.critical || 100;
  const pct = isAwaiting ? 0 : Math.max(4, Math.min(100, Math.round(((sensor.latestValue || 0) / critLimit) * 100)));
  const categoryColor = CATEGORY_ACCENT[sensor.category] || THEME.colors.primaryButton;
  const barColor =
    isAwaiting
      ? 'bg-[#94A3B8]'
      : sensor.status === 'CRITICAL'
      ? 'bg-[#DC2626]'
      : sensor.status === 'WARNING'
      ? 'bg-[#D97706]'
      : 'bg-[#16A34A]';

  return (
    <div
      onClick={onClick}
      className={`mono-card p-5 cursor-pointer transition-all duration-150 space-y-3.5 relative overflow-hidden ${
        selected
          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20 bg-[#F8FAFC]'
          : 'hover:-translate-y-0.5 hover:border-[#CBD5E1] hover:shadow-md'
      }`}
    >
      <div
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: isAwaiting ? '#94A3B8' : categoryColor }}
      />

      <div className="flex items-start justify-between gap-3 pl-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-mono font-semibold text-[#0F172A]">{sensor.sensorId}</span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569]">
              {sensor.hardwareModel}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-mono font-medium">
              {sensor.zoneId}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-[#0F172A] mt-2 truncate">{sensor.name}</h3>
        </div>
        <StatusBadge status={sensor.status} size="xs" />
      </div>

      <div className="space-y-2 pl-1">
        <div className="flex items-baseline justify-between">
          <div className="text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {isAwaiting ? (
              <span className="text-[#64748B]">--</span>
            ) : (
              <>
                {sensor.latestValue} <span className="text-sm font-medium text-[#64748B]">{sensor.unit}</span>
              </>
            )}
          </div>
          <span className="text-xs text-[#64748B]">
            {isAwaiting ? 'Awaiting Wokwi' : `Warn: ${sensor.thresholds?.warning} ${sensor.unit}`}
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-[#F1F5F9] border border-[#E2E8F0] overflow-hidden">
          <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-[#64748B] pt-2.5 pl-1 border-t border-[#E2E8F0]">
        <span className="truncate pr-2">{sensor.location?.label || sensor.zoneId}</span>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 border ${
            isAwaiting
              ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
              : isHardware
              ? 'bg-[#ECFEFF] border-[#A5F3FC] text-[#0E7490]'
              : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
          }`}
        >
          {isAwaiting ? 'AWAITING INPUT' : isHardware ? 'WOKWI / HW' : 'SIMULATED'}
        </span>
      </div>
    </div>
  );
}
