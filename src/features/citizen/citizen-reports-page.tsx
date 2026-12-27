/**
 * The reports a citizen sent. The list itself is
 * components/reports/report-list.
 */
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { NEW_REPORT_PATH } from '@/lib/navigation';
import { ReportList } from '@/components/reports/report-list';
import { buttonClasses } from '@/components/ui/button';
import { Magnetic } from '@/components/ui/magnetic';
import { PageHeader } from '@/components/ui/page-header';

export const CitizenReportsPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Citizen Portal', href: '/citizen/dashboard' }, { label: 'My Reports' }]}
        title="My Reports"
        description="Every neighborhood issue you have reported, and where each one stands."
        actions={
          <Magnetic>
            <Link to={NEW_REPORT_PATH} className={buttonClasses('primary')}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Report an Issue
            </Link>
          </Magnetic>
        }
      />
      <ReportList
        queryKey="citizen-reports"
        defaults={{ sort: 'newest' }}
        groups={['open', 'waiting', 'working']}
        empty={{
          title: 'No reports filed yet',
          description: 'Noticed a pothole, a dark streetlight or a pile of garbage? Report it and follow the repair here.',
          actionText: 'File Your First Report',
          onAction: () => navigate(NEW_REPORT_PATH),
        }}
      />
    </div>
  );
};
