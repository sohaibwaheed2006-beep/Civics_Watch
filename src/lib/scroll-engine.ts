/**
 * Loads the animation libraries (GSAP and Lenis) only when a page needs them.
 */
import type { gsap as Gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';
import type LenisType from 'lenis';

export interface ScrollEngine {
  gsap: typeof Gsap;
  ScrollTrigger: typeof ScrollTriggerType;
  Lenis: typeof LenisType;
}

let engine: Promise<ScrollEngine> | null = null;

/** GSAP, ScrollTrigger and Lenis, fetched once and after the page is usable. */
export function loadScrollEngine(): Promise<ScrollEngine> {
  engine ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('lenis')]).then(
    ([{ gsap }, { ScrollTrigger }, { default: Lenis }]) => {
      gsap.registerPlugin(ScrollTrigger);
      return { gsap, ScrollTrigger, Lenis };
    }
  );
  // A failed download only costs the animation. Try again on the next page.
  engine.catch(() => {
    engine = null;
  });
  return engine;
}

// The smooth scrolling that is running now, if any.
let current: LenisType | null = null;

export const setLenis = (lenis: LenisType | null) => {
  current = lenis;
};

/** Jump to the top of a new page, keeping smooth scrolling in step. */
export function scrollToTop() {
  if (current) current.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}
