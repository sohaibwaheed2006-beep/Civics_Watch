/**
 * Whether this device wants animations. Every animation of the site asks here
 * first.
 */
import { useEffect, useState } from 'react';

const REDUCED = '(prefers-reduced-motion: reduce)';
const FINE_POINTER = '(hover: hover) and (pointer: fine)';

const query = (q: string): MediaQueryList | undefined =>
  typeof window === 'undefined' ? undefined : window.matchMedia?.(q);

export function prefersReducedMotion(): boolean {
  return Boolean(query(REDUCED)?.matches);
}

/** True for a mouse or trackpad; false for touch, where hover effects misfire. */
export function hasFinePointer(): boolean {
  return Boolean(query(FINE_POINTER)?.matches);
}

/** Live value of the OS "reduce motion" setting. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const media = query(REDUCED);
    const onChange = () => setReduced(Boolean(media?.matches));
    media?.addEventListener?.('change', onChange);
    return () => media?.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}