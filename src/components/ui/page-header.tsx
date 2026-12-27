/**
 * The top of a page: where you are, the title, a sentence about it and its
 * main buttons.
 */
import React from 'react';
import { BreadcrumbItem, Breadcrumbs } from './breadcrumbs';

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}

/** Breadcrumbs, title and buttons, the same on every page. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, breadcrumbs, actions }) => (
  <div className="space-y-4">
    {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  </div>
);
