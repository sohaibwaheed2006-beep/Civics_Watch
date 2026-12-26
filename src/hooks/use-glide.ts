import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

/**
 * Positions one shared indicator over whichever child is active, so changing
 * tabs slides the highlight instead of blinking it from place to place.
 *
 * Mark the active child with `data-active="true"`, give the container
 * `position: relative`, and render the indicator with the returned style.
 */
export function useGlide<T extends HTMLElement>(activeKey: string | null) {
  const containerRef = useRef<T>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // The first placement must not animate in from the corner.
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const active = containerRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    if (!active) {
      setBox(null);
      return;
    }
    const next = {
      x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight,
    };
    setBox((prev) =>
      prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h
        ? prev
        : next
    );
  }, []);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const child of Array.from(container.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [measure, activeKey]);

  useLayoutEffect(() => {
    if (!box || ready) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [box, ready]);

  const indicatorStyle: CSSProperties = box
    ? {
        position: 'absolute',
        left: 0,
        top: 0,
        width: box.w,
        height: box.h,
        transform: `translate3d(${box.x}px, ${box.y}px, 0)`,
        transition: ready
          ? 'transform 340ms cubic-bezier(0.3, 1.25, 0.45, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), height 300ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'none',
      }
    : { display: 'none' };

  return { containerRef, indicatorStyle };
}