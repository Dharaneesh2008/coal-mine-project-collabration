/**
 * SMART MINE — Shared Motion Settings & Reusable Framer Motion Variants
 *
 * Safety & Performance Rules:
 * - GPU-composited properties only (`transform`, `opacity`).
 * - Short durations so alerts, readings, and buttons are never delayed or hidden.
 * - Safe pulse durations (>= 1.8s cycle, ~0.55 Hz — well under 3 Hz limit).
 * - Automatically honours `prefers-reduced-motion` via <MotionConfig reducedMotion="user">.
 */

export const DURATION = {
  fast: 0.14,
  normal: 0.22,
  slow: 0.34,
  counter: 0.5,
  chart: 320,
  safePulse: 1.8, // ~0.55 Hz (strictly below 3 Hz photosensitive safety cap)
};

export const EASE = {
  standard: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
};

export const SPRING = {
  snappy: { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 },
  soft: { type: 'spring', stiffness: 280, damping: 28, mass: 0.9 },
  drawer: { type: 'spring', stiffness: 320, damping: 32 },
};

export const pageVariants = {
  initial: { opacity: 0, y: 6 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.normal, ease: EASE.standard },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: DURATION.fast, ease: EASE.exit },
  },
};

export const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.normal, ease: EASE.standard },
  },
};

export const alertSlideIn = {
  initial: { opacity: 0, y: -8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.fast, ease: EASE.standard },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: DURATION.fast, ease: EASE.exit },
  },
};

export const modalOverlay = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DURATION.fast } },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
};

export const modalPanel = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: DURATION.normal, ease: EASE.standard },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 6,
    transition: { duration: DURATION.fast, ease: EASE.exit },
  },
};

export const drawerPanel = {
  initial: { x: '100%' },
  animate: { x: 0, transition: SPRING.drawer },
  exit: { x: '100%', transition: { duration: DURATION.fast, ease: EASE.exit } },
};

export const dropdownPanel = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: DURATION.fast, ease: EASE.standard },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.98,
    transition: { duration: 0.1 },
  },
};

export const tapScale = { scale: 0.98 };
export const hoverLift = { y: -1.5, transition: { duration: DURATION.fast, ease: EASE.standard } };
