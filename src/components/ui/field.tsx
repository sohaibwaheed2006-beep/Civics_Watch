import React from 'react';

/** Shared look of inputs, selects and text areas. */
export const FIELD_CLASS =
  // On dark, fields are recessed (darker than the card they sit on) so they
  // read as inputs rather than as outlines on the surface.
  'block w-full rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder-slate-400 shadow-xs transition-colors hover:border-slate-400 focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:bg-forest-950 dark:shadow-none sm:text-sm';
export const FIELD_ERROR_CLASS =
  'border-rose-400 hover:border-rose-500 focus:border-rose-500 focus:ring-rose-500/20';

export interface FieldProps {
  id: string;
  label?: string;
  required?: boolean;
  /** Adds "(optional)" after the label. */
  optional?: boolean;
  error?: string;
  helperText?: string;
  children: React.ReactNode;
}

/** Label, message and error wiring shared by inputs, selects and textareas. */
export const Field: React.FC<FieldProps> = ({
  id, label, required, optional, error, helperText, children,
}) => (
  <div className="w-full space-y-1.5">
    {label && (
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
        {optional && <span className="ml-1 font-normal text-slate-500">(optional)</span>}
      </label>
    )}
    {children}
    {error ? (
      <p id={`${id}-message`} role="alert" className="text-xs font-medium text-rose-600">
        {error}
      </p>
    ) : helperText ? (
      <p id={`${id}-message`} className="text-xs text-slate-500">
        {helperText}
      </p>
    ) : null}
  </div>
);

/** ARIA attributes that tie a control to its message. */
export const describedBy = (id: string, error?: string, helperText?: string) => ({
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error || helperText ? `${id}-message` : undefined,
});
