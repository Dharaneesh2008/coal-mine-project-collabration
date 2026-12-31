import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, ShieldAlert, X } from 'lucide-react';
import { getSocket } from '../services/socket';
import { SPRING, tapScale } from '../utils/motion';
import { hasPerm, isWorkerRole } from '../utils/roleConfig';

export default function LiveToastStack({ user }) {
  const navigate = useNavigate();
  const [toasts, setToasts] = useState([]);

  const canShowAlerts = Boolean(user && hasPerm(user, 'alerts', 'view') && !isWorkerRole(user));

  useEffect(() => {
    if (!canShowAlerts) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    const onAlertNew = (alert) => {
      if (!alert || alert.status === 'RESOLVED') return;
      const id = alert.alertId || `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [{ ...alert, toastId: id }, ...prev.filter((t) => t.toastId !== id)].slice(0, 3));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.toastId !== id));
      }, 6500);
    };

    socket.on('alert:new', onAlertNew);
    return () => socket.off('alert:new', onAlertNew);
  }, [canShowAlerts]);

  if (!canShowAlerts || toasts.length === 0) return null;

  return (
    <div className="no-print fixed top-20 right-4 z-40 w-80 sm:w-96 space-y-2.5 pointer-events-none">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const isCrit = t.severity === 'CRITICAL';
          return (
            <motion.div
              key={t.toastId}
              layout
              initial={{ opacity: 0, x: 48, scale: 0.92 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.94 }}
              transition={SPRING.mac}
              className={`pointer-events-auto rounded-2xl border p-3.5 shadow-2xl mac-glass ${
                isCrit
                  ? 'bg-[#18181B]/92 border-[#DC2626]/50 text-white'
                  : 'bg-white/90 border-[#E4E4E7] text-[#09090B]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isCrit ? 'bg-[#DC2626] text-white' : 'bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]'
                  }`}
                >
                  {isCrit ? <ShieldAlert className="h-4 w-4 sm-pulse-safe" /> : <AlertTriangle className="h-4 w-4" />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-75">
                      {t.zoneId} • {t.severity}
                    </span>
                    <button
                      onClick={() => setToasts((prev) => prev.filter((x) => x.toastId !== t.toastId))}
                      className="opacity-65 hover:opacity-100 p-0.5"
                      aria-label="Dismiss notification"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5">{t.title}</div>
                  <div className="text-[11px] opacity-80 line-clamp-2 mt-0.5">{t.message}</div>
                  <motion.button
                    whileTap={tapScale}
                    onClick={() => {
                      setToasts((prev) => prev.filter((x) => x.toastId !== t.toastId));
                      navigate('/alerts');
                    }}
                    className={`mt-2 inline-flex items-center gap-1 text-[11px] font-semibold ${
                      isCrit ? 'text-[#FCA5A5] hover:text-white' : 'text-[#09090B] hover:underline'
                    }`}
                  >
                    <span>Inspect Alert</span>
                    <ArrowRight className="h-3 w-3" />
                  </motion.button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
