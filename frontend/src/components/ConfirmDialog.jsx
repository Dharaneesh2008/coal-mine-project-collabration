import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { modalOverlay, modalPanel, tapScale } from '../utils/motion';

export default function ConfirmDialog({
  open,
  title = 'Confirm Action',
  message,
  confirmLabel,
  confirmText,
  cancelLabel = 'Cancel',
  tone = 'danger',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const isDanger = danger || tone === 'danger';
  const label = confirmLabel || confirmText || 'Confirm';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            variants={modalOverlay}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onCancel}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            variants={modalPanel}
            initial="initial"
            animate="animate"
            exit="exit"
            className="relative z-10 w-full max-w-md mono-card p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg border shrink-0 ${
                  isDanger
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-[#F4F4F5] border-[#E4E4E7] text-[#09090B]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#09090B]">{title}</h3>
                <p className="text-xs text-[#52525B] mt-1 leading-relaxed">{message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5 pt-3 border-t border-[#E4E4E7]">
              <motion.button type="button" whileTap={tapScale} onClick={onCancel} className="mono-btn-secondary px-4 py-2 text-xs">
                {cancelLabel}
              </motion.button>
              <motion.button
                type="button"
                whileTap={tapScale}
                onClick={onConfirm}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors ${
                  isDanger ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#18181B] hover:bg-[#27272A]'
                }`}
              >
                {label}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
