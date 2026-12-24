import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { drawerPanel, modalOverlay, tapScale } from '../utils/motion';

export default function DetailDrawer({ open, onClose, title, subtitle, badge, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            variants={modalOverlay}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.aside
            variants={drawerPanel}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-start justify-between gap-3 bg-[#FAFAFA]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-semibold text-[#09090B] truncate">{title}</h3>
                  {badge}
                </div>
                {subtitle && <p className="text-xs text-[#71717A] mt-0.5 font-mono truncate">{subtitle}</p>}
              </div>
              <motion.button
                whileTap={tapScale}
                onClick={onClose}
                className="p-1.5 rounded-lg bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] hover:text-[#09090B]"
                aria-label="Close detail drawer"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
