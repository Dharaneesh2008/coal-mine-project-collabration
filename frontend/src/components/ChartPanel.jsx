import React from 'react';
import { motion } from 'framer-motion';
import { DURATION, EASE } from '../utils/motion';

export default function ChartPanel({ title, subtitle, icon: Icon, actions, children, heightClass = 'h-64' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.normal, ease: EASE.standard }}
      className="mono-card p-5 flex flex-col"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
            {Icon && (
              <span className="p-1.5 rounded-md bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B] shrink-0">
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            <span>{title}</span>
          </h2>
          {subtitle && <p className="text-xs text-[#71717A] mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className={`w-full ${heightClass}`}>{children}</div>
    </motion.div>
  );
}
