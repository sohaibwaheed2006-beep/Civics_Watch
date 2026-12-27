/**
 * Where a page is, for example "Admin Portal / Reports". Every step before it
 * can be a link.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className }) => (
  <nav aria-label="Breadcrumb" className={cn('text-xs text-slate-500', className)}>
    <ol className="flex min-w-0 items-center gap-1.5">
      <li>
        <Link
          to="/dashboard"
          className="-m-1.5 flex items-center rounded-md p-1.5 text-slate-400 transition-colors hover:text-slate-700"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">Dashboard</span>
        </Link>
      </li>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <li key={index} className={cn('flex items-center gap-1.5', isLast ? 'min-w-0' : 'shrink-0')}>
            <ChevronRight className="h-3 w-3 shrink-0 text-slate-300" aria-hidden="true" />
            {item.href && !isLast ? (
              <Link to={item.href} className="py-1 transition-colors hover:text-slate-800">
                {item.label}
              </Link>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className="truncate font-medium text-slate-800">
                {item.label}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);
