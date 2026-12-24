import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Siren } from 'lucide-react';
import { tapScale } from '../utils/motion';

const HOLD_MS = 1200;
const RING_R = 11;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Press-and-hold SOS button with SVG progress ring.
 * Holding for 1.2s calls onHoldComplete directly.
 * A quick tap/click calls onQuickClick (so the confirmation dialog remains reachable immediately).
 */
export default function SosHoldButton({
  disabled = false,
  sending = false,
  label = 'Hold for SOS',
  onHoldComplete,
  onQuickClick,
}) {
  const prefersReduced = useReducedMotion();
  const [progress, setProgress] = useState(0);
  const holdingRef = useRef(false);
  const completedRef = useRef(false);
  const rafRef = useRef(null);
  const startRef = useRef(0);

  const stopHold = (wasRelease = false) => {
    const completed = completedRef.current;
    const wasHolding = holdingRef.current;
    holdingRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
    if (wasRelease && wasHolding && !completed && !disabled && onQuickClick) {
      onQuickClick();
    }
  };

  useEffect(() => () => stopHold(false), []);

  const startHold = () => {
    if (disabled || sending) return;
    holdingRef.current = true;
    completedRef.current = false;
    startRef.current = performance.now();

    const step = (now) => {
      if (!holdingRef.current) return;
      const pct = Math.min(1, (now - startRef.current) / HOLD_MS);
      setProgress(pct);
      if (pct >= 1) {
        completedRef.current = true;
        holdingRef.current = false;
        setProgress(0);
        if (onHoldComplete) onHoldComplete();
        else if (onQuickClick) onQuickClick();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : tapScale}
      disabled={disabled || sending}
      onPointerDown={startHold}
      onPointerUp={() => stopHold(true)}
      onPointerLeave={() => stopHold(false)}
      onPointerCancel={() => stopHold(false)}
      title="Hold 1.2s to trigger immediate SOS, or tap once to confirm"
      className="relative px-4 py-2 rounded-lg text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white inline-flex items-center gap-2 shadow-sm disabled:opacity-60 select-none touch-none min-h-[40px]"
    >
      <span className="relative flex items-center justify-center w-6 h-6 shrink-0">
        <svg className="w-6 h-6 -rotate-90" viewBox="0 0 28 28" aria-hidden="true">
          <circle
            cx="14"
            cy="14"
            r={RING_R}
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="2.5"
          />
          <circle
            cx="14"
            cy="14"
            r={RING_R}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - progress)}
            style={prefersReduced ? undefined : { transition: 'stroke-dashoffset 40ms linear' }}
          />
        </svg>
        <Siren className="h-3.5 w-3.5 absolute" />
      </span>
      <span>{sending ? 'Sending SOS...' : progress > 0 ? 'Keep Holding...' : label}</span>
    </motion.button>
  );
}
