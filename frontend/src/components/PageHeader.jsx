import React from 'react';
import { motion } from 'framer-motion';
import { EASE, SPRING } from '../utils/motion';

export default function PageHeader({ title, subtitle, badge, actions }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING.mac}
      className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-[#E4E4E7]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <motion.h1
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...SPRING.mac, delay: 0.03 }}
            className="text-xl sm:text-[22px] font-semibold text-[#09090B] tracking-[-0.02em]"
          >
            {title}
          </motion.h1>
          {badge && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ ...SPRING.macSnappy, delay: 0.07 }}
            >
              {badge}
            </motion.div>
          )}
        </div>
        {subtitle && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.08, ease: EASE.mac }}
            className="text-[13px] text-[#52525B] mt-0.5"
          >
            {subtitle}
          </motion.p>
        )}
      </div>

      {actions && (
        <motion.div
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...SPRING.mac, delay: 0.06 }}
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          {actions}
        </motion.div>
      )}

      {/* Subtle animated bottom sweep highlight */}
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0.8 }}
        animate={{ scaleX: 1, opacity: 0.35 }}
        transition={{ duration: 0.6, ease: EASE.mac }}
        style={{ transformOrigin: 'left' }}
        className="pointer-events-none absolute -bottom-px left-0 h-[2px] w-24 bg-[#18181B] rounded-full"
      />
    </motion.div>
  );
}
