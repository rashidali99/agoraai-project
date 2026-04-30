import type { Variants, Transition } from 'framer-motion';

/**
 * Shared framer-motion variants for consistent animations across AgoraAI.
 * Keep these small and composable — components can extend or override.
 */

export const EASE_OUT: Transition['ease'] = [0.16, 1, 0.3, 1];
export const EASE_IN_OUT: Transition['ease'] = [0.65, 0, 0.35, 1];

/** Standard fade-up entrance used for chat messages, panel cards, etc. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.16, ease: EASE_OUT },
  },
};

/** Quick fade with no translate — for overlay chrome and popovers. */
export const fade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.18, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: EASE_OUT } },
};

/** Gentle scale-in used for pills, toasts, chips. */
export const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.18, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.12, ease: EASE_OUT },
  },
};

/** Staggered list container. */
export const listStagger: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.04, delayChildren: 0.02 },
  },
};

/** Side-rail slide (e.g., Changelog panel, Comments rail). */
export const slideInFromRight: Variants = {
  hidden: { opacity: 0, x: 24 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.22, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    x: 24,
    transition: { duration: 0.18, ease: EASE_OUT },
  },
};

/** Subtle emphasis pulse — used to draw attention to a newly streamed line. */
export const pulseEmphasis: Variants = {
  hidden: { boxShadow: '0 0 0 0 rgba(16,185,129,0)' },
  visible: {
    boxShadow: [
      '0 0 0 0 rgba(16,185,129,0)',
      '0 0 0 4px rgba(16,185,129,0.18)',
      '0 0 0 0 rgba(16,185,129,0)',
    ],
    transition: { duration: 0.9, ease: EASE_IN_OUT },
  },
};
