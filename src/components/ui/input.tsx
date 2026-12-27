/** A text field with its label, help text and error message. */
import React from 'react';
import { cn } from '@/lib/utils';
import { describedBy, Field, FIELD_CLASS, FIELD_ERROR_CLASS } from './field';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  optional?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  hideRequiredAsterisk?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className, type = 'text', label, error, helperText, optional, leftIcon, rightIcon,
      hideRequiredAsterisk, id, ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <Field
        id={inputId}
        label={label}
        error={error}
        helperText={helperText}
        optional={optional}
        required={props.required && !hideRequiredAsterisk}
      >
        <div className="relative">
          {leftIcon && (
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            type={type}
            {...describedBy(inputId, error, helperText)}
            className={cn(
              FIELD_CLASS,
              'h-11 px-3.5',
              leftIcon && 'pl-10',
              rightIcon && 'pr-11',
              error && FIELD_ERROR_CLASS,
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400">{rightIcon}</div>
          )}
        </div>
      </Field>
    );
  }
);
Input.displayName = 'Input';
