import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/lib/motion';
import { loadScrollEngine } from '@/lib/scroll-engine';
import { cn } from '@/lib/utils';

/**
 * Brings its children up into place as they are scrolled to. Only children
 * that start below the fold are touched, so nothing already on screen moves.
 */
export const Reveal: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, ...props }) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let undo = () => {};
    void loadScrollEngine()
      .then(({ gsap, ScrollTrigger }) => {
        const host = ref.current;
        if (cancelled || !host) return;
        const below = Array.from(host.children).filter(
          (el) => el.getBoundingClientRect().top > window.innerHeight * 0.95
        );
        if (below.length === 0) return;
        const context = gsap.context(() => {
          gsap.set(below, { opacity: 0, y: 22 });
          ScrollTrigger.batch(below, {
            start: 'top 94%',
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, {
                opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', stagger: 0.06,
                overwrite: true, clearProps: 'opacity,transform',
              }),
          });
        });
        undo = () => context.revert();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      undo();
    };
  }, [reduced]);

  return (
    <div ref={ref} data-reveal="" {...props}>
      {children}
    </div>
  );
};

/** A photo that drifts a little slower than the page. Fills its parent. */
export const ParallaxImage: React.FC<{ src: string; className?: string }> = ({ src, className }) => {
  const ref = useRef<HTMLImageElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let undo = () => {};
    void loadScrollEngine()
      .then(({ gsap }) => {
        const image = ref.current;
        if (cancelled || !image?.parentElement) return;
        const tween = gsap.fromTo(
          image,
          { yPercent: 0 },
          {
            yPercent: 9,
            ease: 'none',
            scrollTrigger: { trigger: image.parentElement, start: 'top top+=64', end: 'bottom top', scrub: true },
          }
        );
        undo = () => {
          tween.scrollTrigger?.kill();
          tween.revert();
        };
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      undo();
    };
  }, [reduced]);

  // Taller than its box by as much as it travels, so no edge ever shows.
  return (
    <img ref={ref} src={src} alt="" className={cn('absolute inset-x-0 -top-[10%] h-[120%] w-full object-cover', className)} />
  );
};

export interface MeterProps {
  /** 0 to 100. */
  value: number;
  label: string;
  className?: string;
  barClassName?: string;
}

/** A progress bar that fills the first time it is seen. */
export const Meter: React.FC<MeterProps> = ({ value, label, className, barClassName = 'bg-teal-600' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const width = Math.max(0, Math.min(100, value));

  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    let undo = () => {};
    void loadScrollEngine()
      .then(({ gsap }) => {
        const bar = ref.current;
        if (cancelled || !bar) return;
        const tween = gsap.from(bar, {
          scaleX: 0, duration: 0.8, ease: 'power3.out',
          scrollTrigger: { trigger: bar, start: 'top 98%', once: true },
        });
        undo = () => {
          tween.scrollTrigger?.kill();
          tween.revert();
        };
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      undo();
    };
  }, [reduced]);

  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      className={cn('block h-2 w-full overflow-hidden rounded-full bg-slate-200', className)}
    >
      <span ref={ref} style={{ width: `${width}%` }} className={cn('block h-full origin-left rounded-full', barClassName)} />
    </span>
  );
};
