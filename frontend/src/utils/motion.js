/**
 * SMART MINE — Shared MacBook-Style Motion Settings & Reusable Framer Motion Variants
 *
 * Design Principles:
 * - Rich, fluid Apple/macOS spring physics across every interaction and viewport section.
 * - GPU-composited properties only (`transform`, `opacity`).
 * - Safe pulse durations (>= 1.8s cycle, ~0.55 Hz — well under 3 Hz limit).
 * - Automatically honours `prefers-reduced-motion` via <MotionConfig reducedMotion="user">.
 */

export const DURATION = {
  instant: 0.1,
  fast: 0.16,
  normal: 0.28,
  slow: 0.44,
  counter: 0.6,
  chart: 420,
  safePulse: 1.9,
};

export const EASE = {
  mac: [0.16, 1, 0.3, 1],
  standard: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
};

export const SPRING = {
  mac: { type: 'spring', stiffness: 360, damping: 27, mass: 0.78 },
  macSnappy: { type: 'spring', stiffness: 480, damping: 30, mass: 0.68 },
  macSoft: { type: 'spring', stiffness: 240, damping: 24, mass: 0.9 },
  macBouncy: { type: 'spring', stiffness: 400, damping: 20, mass: 0.75 },
  dock: { type: 'spring', stiffness: 440, damping: 22, mass: 0.62 },
  snappy: { type: 'spring', stiffness: 440, damping: 30, mass: 0.75 },
  soft: { type: 'spring', stiffness: 260, damping: 24, mass: 0.88 },
  drawer: { type: 'spring', stiffness: 340, damping: 30, mass: 0.82 },
};

// macOS Space / Mission Control page switch
export const pageVariants = {
  initial: { opacity: 0, y: 14, scale: 0.982 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      opacity: { duration: 0.24, ease: EASE.mac },
      y: SPRING.mac,
      scale: SPRING.mac,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.99,
    transition: { duration: 0.14, ease: EASE.exit },
  },
};

export const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.03,
    },
  },
};

export const staggerFast = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.03,
      delayChildren: 0.01,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 14, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.macSoft,
  },
};

export const sectionReveal = {
  hidden: { opacity: 0, y: 18, scale: 0.988 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.mac,
  },
};

export const listRowSlide = {
  hidden: { opacity: 0, x: -10 },
  visible: (i = 0) => ({
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.24,
      delay: Math.min(i * 0.03, 0.25),
      ease: EASE.mac,
    },
  }),
};

export const alertSlideIn = {
  initial: { opacity: 0, y: -12, scale: 0.97 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.macBouncy,
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.97,
    transition: { duration: DURATION.fast, ease: EASE.exit },
  },
};

export const modalOverlay = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.22, ease: EASE.mac } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: EASE.exit } },
};

// macOS Sheet / Dialog spring pop
export const modalPanel = {
  initial: { opacity: 0, scale: 0.88, y: 20 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: SPRING.macBouncy,
  },
  exit: {
    opacity: 0,
    scale: 0.93,
    y: 12,
    transition: { duration: 0.15, ease: EASE.exit },
  },
};

export const drawerPanel = {
  initial: { x: '100%', opacity: 0.85 },
  animate: { x: 0, opacity: 1, transition: SPRING.drawer },
  exit: { x: '100%', opacity: 0.85, transition: { duration: 0.18, ease: EASE.exit } },
};

// macOS Popover / Menu spring
export const dropdownPanel = {
  initial: { opacity: 0, y: -8, scale: 0.92 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.macSnappy,
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.94,
    transition: { duration: 0.12, ease: EASE.exit },
  },
};

export const tapScale = { scale: 0.955, transition: { duration: 0.08 } };
export const hoverLift = { y: -3.5, scale: 1.01, transition: SPRING.macSnappy };
export const hoverSlideRight = { x: 4, transition: SPRING.macSnappy };
export const dockHover = { scale: 1.16, y: -3, transition: SPRING.dock };
