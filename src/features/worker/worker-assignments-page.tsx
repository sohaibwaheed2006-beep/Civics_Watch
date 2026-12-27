/** The jobs a worker has. The list itself is components/reports/report-list. */
import React from 'react';
import { ReportList } from '@/components/reports/report-list';
import { PageHeader } from '@/components/ui/page-header';

export const WorkerAssignmentsPage: React.FC = () => (
  <div className="space-y-6">
    <PageHeader
      breadcrumbs={[{ label: 'Worker Portal', href: '/worker/dashboard' }, { label: 'My Work Orders' }]}
      title="Assigned Work Orders"
      description="Your open jobs, the nearest deadline first. Finished ones are under Resolved."
    />
    <ReportList
      queryKey="worker-jobs"
      defaults={{ sort: 'urgent', status: 'open' }}
      groups={['open', 'to_start']}
      attention={['overdue']}
      empty={{
        title: 'No open work orders',
        description: 'New jobs will appear here as soon as an administrator assigns them to you.',
      }}
    />
  </div>
);
