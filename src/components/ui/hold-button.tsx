/**
 * A button that has to be held for a moment. For things that cannot be taken
 * back, such as sending an alert, so that nobody sets them off with one
 * careless click. It also works with the keyboard.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonClasses, ButtonSize } from './button';

export interface HoldButtonProps {
  onConfirm: () => void;
  /** Runs when the press starts. Return false to stop, for example when a form is incomplete. */
  canStart?: () => boolean;
  children: React.ReactNode;
  /** Shown while the button is being held. */
  holdingLabel?: string;
  /** How long to hold, in milliseconds. */
  duration?: number;
  tone?: 'danger' | 'primary' | 'success' | 'sos';
  size?: ButtonSize;
  icon?: React.ReactNode;
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
}

const TONES = {
  danger: {
    base: 'border border-rose-300 bg-white text-rose-700 shadow-xs hover:border-rose-400 hover:bg-rose-50',
    fill: 'bg-rose-600',
  },
  primary: {
    base: 'border border-teal-600 bg-white text-teal-700 shadow-xs hover:bg-teal-50',
    fill: 'bg-teal-600',
  },
  success: {
    base: 'bg-emerald-600 text-white shadow-btn hover:bg-emerald-700',
    fill: 'bg-emerald-800',
  },
  sos: {
    base: 'bg-rose-600 text-white shadow-btn hover:bg-rose-700',
    fill: 'bg-rose-900',
  },
};

/**
 * Hold to confirm, for actions that are hard to undo.
 *
 * Works with a pointer (press and hold) and with Space or Enter held down.
 * Assistive tech usually sends a bare click with no press, so that path asks
 * for a second activation instead of a hold.
 */
export const HoldButton: React.FC<HoldButtonProps> = ({
  onConfirm, canStart, children, holdingLabel = 'Keep holding…', duration = 1100,
  tone = 'danger', size = 'md', icon, isLoading = false, disabled = false, className,
}) => {
  const [phase, setPhase] = useState<'idle' | 'holding' | 'hint' | 'armed'>('idle');
  const timer = useRef<number>();
  const hintTimer = useRef<number>();
  const holding = useRef(false);
  const handledPress = useRef(false);

  const clearTimers = () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(hintTimer.current);
  };
  useEffect(() => clearTimers, []);
  // Disabled buttons do not get the pointerup or keyup that ends a press.
  useEffect(() => {
    if (isLoading) handledPress.current = false;
  }, [isLoading]);

  const start = useCallback(() => {
    if (holding.current || disabled || isLoading) return;
    if (canStart && !canStart()) {
      // Swallow the click that ends this press.
      handledPress.current = true;
      return;
    }
    clearTimers();
    holding.current = true;
    handledPress.current = true;
    setPhase('holding');
    timer.current = window.setTimeout(() => {
      holding.current = false;
      setPhase('idle');
      onConfirm();
    }, duration);
  }, [disabled, isLoading, duration, onConfirm, canStart]);

  const cancel = useCallback(() => {
    if (!holding.current) return;
    clearTimers();
    holding.current = false;
    setPhase('hint');
    hintTimer.current = window.setTimeout(() => setPhase('idle'), 2200);
  }, []);

  const onClick = () => {
    // A click that follows a press we already handled is not a new request.
    if (handledPress.current) {
      handledPress.current = false;
      return;
    }
    if (canStart && !canStart()) return;
    if (phase === 'armed') {
      clearTimers();
      setPhase('idle');
      onConfirm();
      return;
    }
    clearTimers();
    setPhase('armed');
    hintTimer.current = window.setTimeout(() => setPhase('idle'), 5000);
  };

  const label =
    phase === 'holding' ? holdingLabel
    : phase === 'hint' ? 'Press and hold to confirm'
    : phase === 'armed' ? 'Press again to confirm'
    : children;
  const styles = TONES[tone];

  return (
    <button
      type="button"
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      data-holding={phase === 'holding'}
      style={{ '--hold-ms': `${duration}ms` } as React.CSSProperties}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start();
      }}
      onPointerUp={cancel}
      onPointerLeave={() => {
        cancel();
        handledPress.current = false;
      }}
      onPointerCancel={cancel}
      onContextMenu={(e) => holding.current && e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        cancel();
        handledPress.current = false;
      }}
      onBlur={cancel}
      onClick={onClick}
      className={buttonClasses(
        'ghost',
        size,
        cn('relative touch-none overflow-hidden active:scale-100', styles.base, className)
      )}
    >
      <span className={cn('hold-fill', styles.fill)} aria-hidden="true" />
      <span
        className={cn(
          'relative inline-flex items-center gap-2 transition-colors duration-150',
          phase === 'holding' && 'text-white'
        )}
      >
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
        <span aria-live="polite">{label}</span>
      </span>
    </button>
  );
};
