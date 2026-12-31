import React, { useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { getSidebarNavForUser } from '../utils/roleConfig';
import { SPRING, tapScale } from '../utils/motion';

function DockItem({ to, label, icon: Icon, badgeCount = 0, mouseX, end }) {
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const sizeSync = useTransform(distance, [-120, 0, 120], [40, 56, 40]);
  const size = useSpring(sizeSync, { mass: 0.14, stiffness: 280, damping: 18 });

  const iconScaleSync = useTransform(distance, [-120, 0, 120], [1, 1.25, 1]);
  const iconScale = useSpring(iconScaleSync, { mass: 0.14, stiffness: 280, damping: 18 });

  return (
    <NavLink to={to} end={end} className="relative flex flex-col items-center group">
      {({ isActive }) => (
        <>
          <AnimatePresence>
            {hovered && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.92 }}
                transition={SPRING.macSnappy}
                className="pointer-events-none absolute -top-9 px-2.5 py-1 rounded-lg bg-[#09090B]/95 text-white text-[11px] font-medium whitespace-nowrap shadow-lg border border-white/10"
              >
                {label}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            ref={ref}
            style={{ width: size, height: size }}
            whileTap={tapScale}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`relative rounded-xl flex items-center justify-center border transition-colors ${
              isActive
                ? 'bg-[#18181B] text-white border-[#18181B] shadow-md'
                : 'bg-white/90 text-[#18181B] border-[#E4E4E7] hover:bg-white shadow-sm'
            }`}
          >
            <motion.span style={{ scale: iconScale }} className="flex items-center justify-center">
              <Icon className="h-[18px] w-[18px]" />
            </motion.span>

            {badgeCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-mono font-bold flex items-center justify-center shadow">
                {badgeCount}
              </span>
            )}
          </motion.div>

          {/* macOS Dock active dot */}
          <span
            className={`mt-1 h-1 w-1 rounded-full transition-all duration-200 ${
              isActive ? 'bg-[#09090B] scale-100 opacity-100' : 'scale-0 opacity-0'
            }`}
          />
        </>
      )}
    </NavLink>
  );
}

export default function MacDock({ user, activeAlertsCount = 0, onOpenSpotlight }) {
  const mouseX = useMotionValue(Infinity);
  const [minimized, setMinimized] = useState(false);

  const navItems = getSidebarNavForUser(user).slice(0, 7);
  if (navItems.length === 0) return null;

  return (
    <div className="no-print hidden md:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex-col items-center pointer-events-none">
      <AnimatePresence mode="wait">
        {minimized ? (
          <motion.button
            key="dock-pill"
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            transition={SPRING.macSnappy}
            whileHover={{ y: -2 }}
            whileTap={tapScale}
            onClick={() => setMinimized(false)}
            className="pointer-events-auto px-3.5 py-1.5 rounded-full bg-white/85 border border-[#E4E4E7] mac-glass shadow-lg text-[11px] font-medium text-[#09090B] flex items-center gap-1.5"
            title="Show Quick Dock"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Quick Dock</span>
          </motion.button>
        ) : (
          <motion.div
            key="dock-bar"
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={SPRING.mac}
            onMouseMove={(e) => mouseX.set(e.pageX)}
            onMouseLeave={() => mouseX.set(Infinity)}
            className="pointer-events-auto flex items-end gap-2 px-3 pt-2.5 pb-1.5 rounded-2xl bg-white/75 border border-[#E4E4E7]/90 mac-glass shadow-[0_14px_38px_rgba(9,9,11,0.14)]"
          >
            {navItems.map((item) => (
              <DockItem
                key={item.to}
                to={item.to}
                label={item.label}
                icon={item.icon}
                end={item.end}
                badgeCount={item.to === '/alerts' ? activeAlertsCount : 0}
                mouseX={mouseX}
              />
            ))}

            <div className="h-7 w-px bg-[#E4E4E7] mx-0.5 self-center" />

            <motion.button
              type="button"
              whileHover={{ scale: 1.12, y: -2, transition: SPRING.dock }}
              whileTap={tapScale}
              onClick={onOpenSpotlight}
              title="Spotlight Search (Ctrl/⌘ + K)"
              className="mb-2 h-10 w-10 rounded-xl bg-[#18181B] text-white flex items-center justify-center shadow-sm"
            >
              <Search className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={() => setMinimized(true)}
              title="Minimize Quick Dock"
              aria-label="Minimize Quick Dock"
              className="mb-2.5 p-1 rounded-lg text-[#71717A] hover:text-[#09090B] hover:bg-[#F4F4F5] transition-colors"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
