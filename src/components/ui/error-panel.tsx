/** Shown when something could not be loaded, with a "Try again" button. */
import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/utils';

export interface ErrorPanelProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorPanel: React.FC<ErrorPanelProps> = ({
  title = 'This did not load',
  message = 'The server did not answer as expected. Check your connection and try again.',
  onRetry,
  className,
}) => (
  <div
    role="alert"
    className={cn(
      'flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 p-8 text-center',
      className
    )}
  >
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
      <AlertCircle className="h-6 w-6" aria-hidden="true" />
    </div>
    <h3 className="text-base font-semibold text-rose-900">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-rose-800">{message}</p>
    {onRetry && (
      <Button
        variant="outline"
        onClick={onRetry}
        leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        className="mt-5"
      >
        Try Again
      </Button>
    )}
  </div>
);
