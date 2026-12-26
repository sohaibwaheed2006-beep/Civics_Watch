import { useEffect } from 'react';
import { hasFinePointer, useReducedMotion } from '@/lib/motion';
import { loadScrollEngine, setLenis } from '@/lib/scroll-engine';

/**
 * Smooth wheel scrolling (Lenis) for mouse users. Touch screens already scroll
 * smoothly, and people who ask for less motion get the browser's own scroll.
 */
export const SmoothScroll: React.FC = () => {
  const reduced = useReducedMotion();

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;

    void loadScrollEngine()
      .then(({ gsap, ScrollTrigger, Lenis }) => {
        if (cancelled) return;

        // Data arriving changes the page height, and with it every trigger.
        let timer = 0;
        const resize = new ResizeObserver(() => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
        });
        resize.observe(document.body);
        const stops = [() => resize.disconnect(), () => window.clearTimeout(timer)];

        if (!reduced && hasFinePointer()) {
          const lenis = new Lenis({
            lerp: 0.14,
            // Maps zoom with the wheel, and an open dialog holds the page still.
            prevent: (node) =>
              document.body.style.overflow === 'hidden' ||
              Boolean(node.closest?.('.leaflet-container, .menu-panel, [data-lenis-prevent]')),
          });
          const tick = (time: number) => lenis.raf(time * 1000);
          lenis.on('scroll', ScrollTrigger.update);
          gsap.ticker.add(tick);
          setLenis(lenis);
          stops.push(() => {
            gsap.ticker.remove(tick);
            setLenis(null);
            lenis.destroy();
          });
        }
        stop = () => stops.forEach((fn) => fn());
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      stop();
    };
  }, [reduced]);

  return null;
};
