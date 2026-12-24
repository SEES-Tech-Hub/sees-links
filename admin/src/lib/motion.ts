import type { Transition, Variants } from "motion/react";

export const soft: Transition = { duration: 0.24, ease: [0.2, 0.7, 0.2, 1] };

/** Whole pages: a quick fade out, then the new page's parts settle in one by one. */
export const page: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: 0.16, staggerChildren: 0.05 } },
  gone: { opacity: 0, transition: { duration: 0.1 } },
};

export const section: Variants = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: soft },
};

/** Rows in a list. Later rows don't keep people waiting. */
export const row = (index: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { ...soft, delay: Math.min(index, 8) * 0.025 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
});
