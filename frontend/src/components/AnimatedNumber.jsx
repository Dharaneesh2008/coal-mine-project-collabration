import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * Smoothly counts up numeric KPI values using requestAnimationFrame.
 * Respects `prefers-reduced-motion` and freezes immediately when `frozen` is true
 * (used for stale, offline, or disconnected readings).
 */
export default function AnimatedNumber({ value, duration = 450, frozen = false }) {
  const prefersReduced = useReducedMotion();
  const isPureNumber = typeof value === 'number' && Number.isFinite(value);
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(isPureNumber ? value : 0);

  useEffect(() => {
    if (!isPureNumber || prefersReduced || frozen) {
      setDisplay(value);
      if (isPureNumber) prevRef.current = value;
      return;
    }

    const from = Number.isFinite(prevRef.current) ? prevRef.current : 0;
    const to = value;
    if (from === to) {
      setDisplay(to);
      return;
    }

    const startTime = performance.now();
    const isInt = Number.isInteger(to) && Number.isInteger(from);
    let rafId = 0;

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (to - from) * eased;
      setDisplay(isInt ? Math.round(next) : Number(next.toFixed(1)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration, isPureNumber, prefersReduced, frozen]);

  return <>{isPureNumber ? display : value}</>;
}
