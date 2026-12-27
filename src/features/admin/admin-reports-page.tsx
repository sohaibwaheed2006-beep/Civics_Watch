/**
 * All reports of the city, with every filter. The list itself is
 * components/reports/report-list.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { departmentService } from '@/services/department-service';
import { ReportList } from '@/components/reports/report-list';
import { PageHeader } from '@/components/ui/page-header';

export const AdminReportsPage: React.FC = () => {
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getDepartments(),
  });
  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Report Management' }]}
        title="Municipal Report Management"
        description="Open reports from across the city, the most urgent first. Choose All Statuses to see closed ones too."
      />
      <ReportList
        queryKey="admin-reports"
        defaults={{ sort: 'urgent', status: 'open', view: 'table' }}
        groups={['open', 'waiting', 'working']}
        attention={['unassigned', 'overdue']}
        departments={departments}
        empty={{
          title: 'No open reports',
          description: 'New reports appear here as soon as people send them in.',
        }}
      />
    </div>
  );
};
