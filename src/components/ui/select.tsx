/** A drop-down field for forms, with its label, help text and error message. */
import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { describedBy, Field, FIELD_CLASS, FIELD_ERROR_CLASS } from './field';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, helperText, options, children, id, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;

    return (
      <Field id={selectId} label={label} error={error} helperText={helperText} required={props.required}>
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            {...describedBy(selectId, error, helperText)}
            className={cn(
              FIELD_CLASS,
              'h-11 cursor-pointer appearance-none px-3.5 pr-10',
              error && FIELD_ERROR_CLASS,
              className
            )}
            {...props}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
        </div>
      </Field>
    );
  }
);
Select.displayName = 'Select';
