import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { DURATION, EASE, tapScale } from '../utils/motion';

export default function ErrorState({ title = 'Telemetry Error', message, onRetry }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: DURATION.normal, ease: EASE.standard }}
      className="mono-card p-5 border-[#FECACA] bg-[#FEF2F2] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-[#09090B]">{title}</h3>
          <p className="text-xs text-[#52525B] mt-0.5">{message || 'Unable to load requested data from backend API.'}</p>
        </div>
      </div>
      {onRetry && (
        <motion.button whileTap={tapScale} onClick={onRetry} className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </motion.button>
      )}
    </motion.div>
  );
}
