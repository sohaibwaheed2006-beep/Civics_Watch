/**
 * A text field with several lines, with its label, help text and error
 * message.
 */
import React from 'react';
import { cn } from '@/lib/utils';
import { describedBy, Field, FIELD_CLASS, FIELD_ERROR_CLASS } from './field';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  optional?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, optional, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <Field
        id={inputId}
        label={label}
        error={error}
        helperText={helperText}
        optional={optional}
        required={props.required}
      >
        <textarea
          ref={ref}
          id={inputId}
          {...describedBy(inputId, error, helperText)}
          className={cn(FIELD_CLASS, 'px-3.5 py-2.5 leading-relaxed', error && FIELD_ERROR_CLASS, className)}
          {...props}
        />
      </Field>
    );
  }
);
Textarea.displayName = 'Textarea';
