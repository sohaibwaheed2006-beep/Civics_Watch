/** An on and off switch. */
import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name. Pass `showLabel` to print it next to the switch. */
  label: string;
  showLabel?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/** On/off switch whose thumb stretches when pressed and squashes on landing. */
export const Switch: React.FC<SwitchProps> = ({
  checked, onChange, label, showLabel = false, icon, disabled, className,
}) => {
  const [squash, setSquash] = useState(false);
  const previous = useRef(checked);

  // Squash on any change, including one made elsewhere (another tab, the OS
  // theme), but not on first render.
  useEffect(() => {
    if (previous.current === checked) return;
    previous.current = checked;
    setSquash(true);
  }, [checked]);

  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('switch disabled:cursor-not-allowed disabled:opacity-50', !showLabel && className)}
    >
      <span
        className="switch-thumb"
        data-squash={squash}
        onAnimationEnd={() => setSquash(false)}
        aria-hidden="true"
      >
        {icon}
      </span>
    </button>
  );

  if (!showLabel) return control;
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-sm font-medium text-slate-800', className)}>
      {control}
      <span aria-hidden="true" onClick={() => !disabled && onChange(!checked)} className="cursor-pointer">
        {label}
      </span>
    </span>
  );
};