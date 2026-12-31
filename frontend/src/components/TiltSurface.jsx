import React, { useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { SPRING, tapScale } from '../utils/motion';

/**
 * Apple TV / macOS–inspired 3D perspective tilt surface with specular glare.
 */
export default function TiltSurface({
  children,
  className = '',
  maxTilt = 5.5,
  onClick,
  role,
  tabIndex,
  onKeyDown,
  disabled = false,
}) {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareOpacity = useMotionValue(0);

  const rotateX = useSpring(rawX, { stiffness: 320, damping: 24 });
  const rotateY = useSpring(rawY, { stiffness: 320, damping: 24 });
  const glare = useMotionTemplate`radial-gradient(240px circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.22), transparent 72%)`;

  const handleMove = (e) => {
    if (prefersReduced || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawX.set((0.5 - py) * maxTilt * 2);
    rawY.set((px - 0.5) * maxTilt * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareOpacity.set(1);
    ref.current.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
    glareOpacity.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onClick={onClick}
      role={role}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        prefersReduced
          ? undefined
          : {
              transformPerspective: 950,
              rotateX,
              rotateY,
            }
      }
      whileHover={disabled ? undefined : { y: -4, scale: 1.012, transition: SPRING.macSnappy }}
      whileTap={onClick && !disabled ? tapScale : undefined}
      className={`relative ${className}`}
    >
      {children}
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{ background: glare, opacity: glareOpacity }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200 z-20"
        />
      )}
    </motion.div>
  );
}
