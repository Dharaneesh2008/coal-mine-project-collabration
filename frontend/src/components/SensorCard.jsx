import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import StatusBadge from './StatusBadge';
import AnimatedNumber from './AnimatedNumber';
import TiltSurface from './TiltSurface';
import { EASE, SPRING } from '../utils/motion';

export default function SensorCard({ sensor, selected = false, onClick }) {
  const prevValRef = useRef(sensor?.latestValue);
  const [pulseTick, setPulseTick] = useState(false);

  useEffect(() => {
    if (sensor && sensor.latestValue !== prevValRef.current) {
      prevValRef.current = sensor.latestValue;
      setPulseTick(true);
      const id = setTimeout(() => setPulseTick(false), 650);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [sensor?.latestValue]);

  if (!sensor) return null;
  const isHardware = sensor.sourceMode === 'HARDWARE';
  const isAwaiting = sensor.status === 'OFFLINE' || sensor.deviceId === 'AWAITING-WOKWI';
  const critLimit = sensor.thresholds?.critical || 100;
  const warnLimit = sensor.thresholds?.warning || Math.round(critLimit * 0.6);
  const warnPct = Math.max(10, Math.min(92, Math.round((warnLimit / critLimit) * 100)));
  const pct = isAwaiting ? 0 : Math.max(4, Math.min(100, Math.round(((sensor.latestValue || 0) / critLimit) * 100)));

  const leftStrip =
    isAwaiting
      ? 'bg-[#D4D4D8]'
      : sensor.status === 'CRITICAL'
      ? 'bg-[#DC2626]'
      : sensor.status === 'WARNING'
      ? 'bg-[#D97706]'
      : 'bg-[#18181B]';

  const barColor =
    isAwaiting
      ? 'bg-[#A1A1AA]'
      : sensor.status === 'CRITICAL'
      ? 'bg-[#DC2626]'
      : sensor.status === 'WARNING'
      ? 'bg-[#D97706]'
      : 'bg-[#16A34A]';

  return (
    <TiltSurface
      maxTilt={isAwaiting ? 0 : 4.5}
      disabled={isAwaiting}
      onClick={onClick}
      className={`mono-card mac-spotlight-card p-5 cursor-pointer transition-all duration-200 space-y-3.5 relative overflow-hidden ${
        selected
          ? 'border-[#09090B] ring-2 ring-[#09090B]/15 bg-[#FAFAFA] shadow-md'
          : 'hover:border-[#A1A1AA] hover:shadow-xl'
      } ${pulseTick ? 'ring-2 ring-[#2563EB]/25' : ''} ${isAwaiting ? 'opacity-85' : ''}`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${leftStrip}`} />

      <div className="relative z-10 flex items-start justify-between gap-3 pl-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-mono font-semibold text-[#09090B]">{sensor.sensorId}</span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] font-medium">
              {sensor.hardwareModel}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#18181B] text-white font-mono font-medium">
              {sensor.zoneId}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-[#09090B] mt-2 truncate">{sensor.name}</h3>
        </div>
        <StatusBadge status={sensor.status} size="xs" />
      </div>

      <div className="relative z-10 space-y-2 pl-1.5">
        <div className="flex items-baseline justify-between">
          <motion.div
            animate={pulseTick ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={SPRING.macSnappy}
            className="text-2xl font-semibold font-mono tabular-nums text-[#09090B]"
          >
            {isAwaiting ? (
              <span className="text-[#71717A]">--</span>
            ) : (
              <>
                <AnimatedNumber value={sensor.latestValue} frozen={isAwaiting} />{' '}
                <span className="text-xs font-medium text-[#71717A]">{sensor.unit}</span>
              </>
            )}
          </motion.div>
          <span className="text-[11px] font-mono text-[#71717A]">
            {isAwaiting ? 'Awaiting signal' : `Warn ${warnLimit} / Crit ${critLimit}`}
          </span>
        </div>

        <div className="relative h-2 w-full rounded-full bg-[#F4F4F5] border border-[#E4E4E7] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.48, ease: EASE.mac }}
            className={`h-full ${barColor}`}
          />
          {!isAwaiting && (
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#09090B]/35"
              style={{ left: `${warnPct}%` }}
              title={`Warning threshold (${warnLimit} ${sensor.unit})`}
            />
          )}
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between text-xs text-[#71717A] pt-2.5 pl-1.5 border-t border-[#E4E4E7]">
        <span className="truncate pr-2">{sensor.location?.label || sensor.zoneId}</span>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 border ${
            isAwaiting
              ? 'bg-[#FAFAFA] border-[#E4E4E7] text-[#71717A]'
              : isHardware
              ? 'bg-[#ECFEFF] border-[#A5F3FC] text-[#0E7490]'
              : 'bg-[#F4F4F5] border-[#D4D4D8] text-[#18181B]'
          }`}
        >
          {isAwaiting ? 'AWAITING INPUT' : isHardware ? 'WOKWI / HW' : 'SIMULATED'}
        </span>
      </div>
    </TiltSurface>
  );
}
