/**
 * Lets a button lean a little towards the mouse. Does nothing on touch
 * screens or when the device asks for less motion.
 */
import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { hasFinePointer, prefersReducedMotion } from '@/lib/motion';

export interface MagneticProps {
  children: React.ReactNode;
  /** Fraction of the pointer's offset the element follows. */
  strength?: number;
  /** How far outside the element the pull starts, in pixels. */
  reach?: number;
  className?: string;
}

/** The furthest a button may drift from its place, in pixels. */
const LIMIT = 7;
const clamp = (n: number) => Math.max(-LIMIT, Math.min(LIMIT, n));

/**
 * Pulls its child a few pixels towards a nearby mouse pointer and springs back
 * when the pointer leaves. Does nothing on touch or with reduced motion.
 */
export const Magnetic: React.FC<MagneticProps> = ({
  children, strength = 0.28, reach = 28, className,
}) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !hasFinePointer() || prefersReducedMotion()) return;

    let frame = 0;
    const pos = { x: 0, y: 0 };
    const velocity = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    const tick = () => {
      for (const axis of ['x', 'y'] as const) {
        velocity[axis] = (velocity[axis] + (target[axis] - pos[axis]) * 0.16) * 0.72;
        pos[axis] += velocity[axis];
      }
      const settled =
        Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) < 0.05 &&
        Math.abs(velocity.x) + Math.abs(velocity.y) < 0.05;
      if (settled) {
        pos.x = target.x;
        pos.y = target.y;
        frame = 0;
      } else {
        frame = requestAnimationFrame(tick);
      }
      el.style.transform =
        pos.x || pos.y ? `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0)` : '';
    };

    const onMove = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      // The box already includes the current pull, so measure from its rest spot.
      const cx = box.left - pos.x + box.width / 2;
      const cy = box.top - pos.y + box.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const near = Math.abs(dx) < box.width / 2 + reach && Math.abs(dy) < box.height / 2 + reach;
      target.x = near ? clamp(dx * strength) : 0;
      target.y = near ? clamp(dy * strength) : 0;
      const moving = target.x !== pos.x || target.y !== pos.y;
      if (moving && !frame) frame = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
      el.style.transform = '';
    };
  }, [strength, reach]);

  return (
    <span ref={ref} className={cn('inline-flex will-change-transform', className)}>
      {children}
    </span>
  );
};
