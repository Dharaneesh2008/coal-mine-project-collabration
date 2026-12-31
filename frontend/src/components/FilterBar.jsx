import React from 'react';
import { motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import { SPRING } from '../utils/motion';

export default function FilterBar({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING.macSoft}
      className="mono-card p-3.5 sm:p-4 flex flex-wrap items-center gap-3"
    >
      <SlidersHorizontal className="h-4 w-4 text-[#18181B] hidden sm:block shrink-0" />
      {children}
    </motion.div>
  );
}
