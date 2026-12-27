/** A card with a heading, an icon and room for a button. */
import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './card';

export interface SectionCardProps {
  title: string;
  icon?: LucideIcon;
  description?: string;
  /** Sits at the right end of the title row. */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** Card with an icon and a title, the building block of most pages. */
export const SectionCard: React.FC<SectionCardProps> = ({
  title, icon: Icon, description, action, className, children,
}) => (
  <Card className={className}>
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <CardTitle className="flex items-center gap-2 text-base">
          {Icon && <Icon className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />}
          {title}
        </CardTitle>
        {action}
      </div>
      {description && <CardDescription className="text-xs">{description}</CardDescription>}
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);
