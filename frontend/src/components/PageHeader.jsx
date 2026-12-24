import React from 'react';
import { motion } from 'framer-motion';
import { DURATION, EASE } from '../utils/motion';

export default function PageHeader({ title, subtitle, badge, actions }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.normal, ease: EASE.standard }}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E4E4E7]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-[22px] font-semibold text-[#09090B] tracking-[-0.02em]">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="text-[13px] text-[#52525B] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </motion.div>
  );
}
