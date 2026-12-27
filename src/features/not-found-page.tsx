/** Shown for an address that does not exist. */
import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/ui/logo';
import { buttonClasses } from '@/components/ui/button';

export const NotFoundPage: React.FC = () => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
    <Logo />
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">
        There is no page at this address. It may have moved, or the link may be mistyped.
      </p>
    </div>
    <Link to="/dashboard" className={buttonClasses('primary')}>
      Go to my dashboard
    </Link>
  </main>
);