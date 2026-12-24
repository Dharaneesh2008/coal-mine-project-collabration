import React from 'react';
import { motion } from 'framer-motion';
import { Inbox } from 'lucide-react';
import { DURATION, EASE } from '../utils/motion';

export default function EmptyState({ icon: Icon = Inbox, title = 'No data available', description, action }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: DURATION.normal, ease: EASE.standard }}
      className="mono-card p-10 flex flex-col items-center justify-center text-center"
    >
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        transition={{ duration: DURATION.slow, ease: EASE.standard }}
        className="h-11 w-11 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center text-[#18181B] mb-3"
      >
        <Icon className="h-5 w-5" />
      </motion.div>
      <h3 className="text-sm font-semibold text-[#09090B]">{title}</h3>
      {description && <p className="text-xs text-[#71717A] mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </motion.div>
  );
}
