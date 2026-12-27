/** The page around components/maps/issue-map, with a title for each role. */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { reportService } from '@/services/report-service';
import { IssueMap } from '@/components/maps/issue-map';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Role } from '@/types/auth';
import { reportsPath } from '@/lib/navigation';

const COPY: Record<Role, { portal: string; crumb: string; title: string; description: string }> = {
  citizen: {
    portal: 'Citizen Portal',
    crumb: 'Community Issue Map',
    title: 'Neighborhood Issue Map',
    description: 'Problems reported around you, the repairs under way and the ones already finished.',
  },
  worker: {
    portal: 'Worker Portal',
    crumb: 'Field Navigation Map',
    title: 'Field Technician Navigation Map',
    description: 'Every open issue in the city. Your own jobs have a larger pin with an indigo outline.',
  },
  admin: {
    portal: 'Admin Portal',
    crumb: 'Municipal Issue Map',
    title: 'Municipal Incident Map',
    description: 'Every reported issue across the city, by status, category and priority.',
  },
};

/** The issue map. All three roles use it; the worker's opens on open jobs. */
export const MapPage: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['map-reports'],
    queryFn: () => reportService.getMapReports(),
  });
  if (!user) return null;
  const copy = COPY[user.role];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: copy.portal, href: `/${user.role}/dashboard` }, { label: copy.crumb }]}
        title={copy.title}
        description={copy.description}
      />
      {isError ? (
        <ErrorPanel onRetry={refetch} message="The map data did not load. Check your connection and try again." />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading the map"
          skeleton={<Skeleton className="h-[calc(100dvh-13rem)] min-h-[32rem] rounded-2xl" />}
        >
          {data && (
            <IssueMap
              reports={data}
              baseDetailRoute={reportsPath(user.role)}
              highlightWorkerId={user.role === 'worker' ? user.id : undefined}
              defaultStatus={user.role === 'worker' ? 'open' : 'all'}
            />
          )}
        </SkeletonHandoff>
      )}
    </div>
  );
};
