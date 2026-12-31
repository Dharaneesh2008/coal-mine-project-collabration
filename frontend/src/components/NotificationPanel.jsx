import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Bell, CheckCircle2, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import { dropdownPanel, EASE, SPRING, tapScale } from '../utils/motion';

export default function NotificationPanel({
  open,
  onClose,
  alerts = [],
  onAcknowledge,
  footerTo = '/',
  footerLabel = 'Open Module Queue',
}) {
  const activeAlerts = alerts.filter((a) => a.status !== 'RESOLVED');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={dropdownPanel}
          initial="initial"
          animate="animate"
          exit="exit"
          className="absolute right-0 top-12 w-80 sm:w-96 z-50 rounded-2xl bg-white/95 mac-glass border border-[#E4E4E7] shadow-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#E4E4E7] bg-[#FAFAFA]/90 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B]">
              <Bell className="h-4 w-4 text-[#09090B]" />
              <span>Safety Notifications</span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#E4E4E7] text-[#52525B]">
              {activeAlerts.length} Unresolved
            </span>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E4E4E7]">
            {activeAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#71717A]">
                All mine zones nominal. No active incident notifications.
              </div>
            ) : (
              activeAlerts.slice(0, 8).map((a, idx) => (
                <motion.div
                  key={a.alertId}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.03, duration: 0.2, ease: EASE.mac }}
                  className="p-3.5 hover:bg-[#FAFAFA] transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#09090B] flex items-center gap-1.5 truncate">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          a.severity === 'CRITICAL' ? 'text-[#DC2626] sm-pulse-safe' : 'text-[#D97706]'
                        }`}
                      />
                      <span className="truncate">{a.title}</span>
                    </span>
                    <StatusBadge status={a.severity} size="xs" />
                  </div>
                  <p className="text-[11px] text-[#52525B] line-clamp-2">{a.message}</p>
                  <div className="flex items-center justify-between text-[11px] text-[#71717A] pt-1">
                    <span className="font-mono">
                      {a.zoneId} • {new Date(a.createdAt).toLocaleTimeString()}
                    </span>
                    {a.status === 'ACTIVE' && onAcknowledge && (
                      <motion.button
                        whileTap={tapScale}
                        onClick={() => onAcknowledge(a.alertId)}
                        className="inline-flex items-center gap-1 text-[#09090B] hover:underline font-semibold"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Acknowledge
                      </motion.button>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>

          <Link
            to={footerTo}
            onClick={onClose}
            className="px-4 py-2.5 bg-[#FAFAFA] border-t border-[#E4E4E7] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#09090B] hover:bg-[#F4F4F5] transition-colors"
          >
            <span>{footerLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
