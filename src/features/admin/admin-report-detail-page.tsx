/**
 * One report, for the admin: give it to a worker, change its status, and see
 * similar reports. While nobody has it, the server suggests a department and
 * a worker.
 */
import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, Layers, UserCheck } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { aiService } from '@/services/ai-service';
import { reportService } from '@/services/report-service';
import { parseApiError } from '@/lib/api-errors';
import { isOpenStatus, STATUS_DETAILS } from '@/lib/constants';
import { plural } from '@/lib/formatters';
import { getPermittedStatusTransitions } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { AssignReportPayload, Report, ReportStatus } from '@/types/report';
import {
  ActivityCard, DetailError, DetailLayout, DetailSkeleton, findResolutionNote, LocationCard, PhotosCard,
  ProgressCard, ReportHeaderCard, ResolutionBox, ResponsibleCard, SubmittedAt, useReportHistory,
} from '@/components/reports/report-sections';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { MenuItem, Popover } from '@/components/ui/menu';
import { Modal } from '@/components/ui/modal';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { AssignDialog } from './assign-dialog';

/** Reports about the same problem, found by the server. */
interface Cluster {
  clusterId: number | null;
  canonicalReportId: number;
  members: { id: number; title: string }[];
}

export const AdminReportDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['report-detail', id],
    queryFn: () => reportService.getReportById(id as string),
    enabled: Boolean(id),
  });

  if (error && !report) {
    return <DetailError error={error} backHref="/admin/reports" backLabel="Back to Reports" onRetry={refetch} />;
  }
  return (
    <SkeletonHandoff loading={isLoading} label="Loading the report" skeleton={<DetailSkeleton />}>
      {report && <ReportDetail key={report.id} report={report} />}
    </SkeletonHandoff>
  );
};

/** The page once the report is loaded. */
const ReportDetail: React.FC<{ report: Report }> = ({ report }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const history = useReportHistory(report.id);
  const [assigning, setAssigning] = useState(false);
  const [nextStatus, setNextStatus] = useState<ReportStatus | null>(null);

  const open = isOpenStatus(report.status);
  const unassigned = open && !report.assignedWorkerId;
  // Choosing "Assigned" with nobody to do the work makes no sense; the assign
  // form covers that step.
  const transitions = getPermittedStatusTransitions(user, report.status).filter(
    (s) => s !== 'assigned' || report.assignedWorkerId
  );

  const suggestion = useQuery({
    queryKey: ['auto-route', String(report.id)],
    queryFn: () => aiService.autoRoute(report.id),
    enabled: unassigned,
    staleTime: 60_000,
  });
  const cluster = useQuery({
    queryKey: ['report-cluster', String(report.id)],
    queryFn: () => aiService.cluster(Number(report.id)) as Promise<Cluster>,
    enabled: Boolean(report.incidentClusterId),
  });
  const related = cluster.data?.members.filter((m) => String(m.id) !== String(report.id)) ?? [];

  // A change here shows in many lists, so all of them are loaded again.
  const refresh = () => {
    for (const key of [
      'report-detail', 'report-history', 'admin-reports', 'admin-assignments', 'admin-analytics', 'map-reports', 'auto-route',
    ]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const assign = useMutation({
    mutationFn: (payload: AssignReportPayload) => reportService.assignReport(report.id, payload),
    onSuccess: () => {
      toast.success('The worker and the person who reported it have been told.', 'Worker assigned');
      setAssigning(false);
      refresh();
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <>
      <DetailLayout
        breadcrumbs={[
          { label: 'Admin Portal', href: '/admin/dashboard' },
          { label: 'Report Management', href: '/admin/reports' },
          { label: `Report #${report.id}` },
        ]}
        header={
          <>
            <ReportHeaderCard
              report={report}
              actions={
                <>
                  {transitions.length > 0 && (
                    <Popover
                      role="menu"
                      label="Change status"
                      align="end"
                      className="w-56"
                      trigger={(props, isOpenMenu) => (
                        <Button
                          variant="outline"
                          size="sm"
                          {...props}
                          rightIcon={
                            <ChevronDown
                              className={cn('h-4 w-4 transition-transform duration-200', isOpenMenu && 'rotate-180')}
                              aria-hidden="true"
                            />
                          }
                        >
                          Change Status
                        </Button>
                      )}
                    >
                      {(close) =>
                        transitions.map((status) => (
                          <MenuItem
                            key={status}
                            tone={status === 'rejected' ? 'danger' : 'default'}
                            icon={<span className={cn('h-2 w-2 rounded-full', STATUS_DETAILS[status].dotClass)} aria-hidden="true" />}
                            onClick={() => {
                              close();
                              setNextStatus(status);
                            }}
                          >
                            {STATUS_DETAILS[status].label}
                          </MenuItem>
                        ))
                      }
                    </Popover>
                  )}
                  {open && (
                    <Button
                      variant={unassigned ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => setAssigning(true)}
                      leftIcon={<UserCheck className={cn('h-4 w-4', !unassigned && 'text-teal-600')} aria-hidden="true" />}
                    >
                      {unassigned ? 'Assign Worker' : 'Reassign Worker'}
                    </Button>
                  )}
                </>
              }
              footer={
                <>
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <Avatar name={report.citizenName} role="citizen" size="xs" />
                    <span className="font-semibold text-slate-800">{report.citizenName}</span>
                    <a href={`mailto:${report.citizenEmail}`} className="break-all hover:text-teal-700">
                      {report.citizenEmail}
                    </a>
                  </span>
                  <SubmittedAt report={report} />
                </>
              }
            >
              {report.status === 'resolved' && (
                <ResolutionBox title="What the field team did" note={findResolutionNote(history.data) || 'No note was left.'} />
              )}
            </ReportHeaderCard>

            {report.resolutionFlaggedForReview && (
              <Notice tone="amber" icon={AlertTriangle} title="The repair photo needs a second look">
                <p>
                  {report.resolutionReviewReason || 'It does not clearly show the problem that was reported.'} This is an
                  automatic check, so compare the photos yourself. Reopen the report if the repair is not there.
                </p>
              </Notice>
            )}
            {related.length > 0 && (
              <Notice tone="indigo" icon={Layers} title={`${plural(related.length, 'other report')} about the same problem`}>
                <p>Resolving report #{cluster.data?.canonicalReportId} closes all of them.</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {related.slice(0, 10).map((m) => (
                    <li key={m.id}>
                      <Link
                        to={`/admin/reports/${m.id}`}
                        title={m.title}
                        className="inline-flex h-8 items-center rounded-md border border-indigo-300 bg-white px-2.5 font-mono font-semibold text-indigo-800 hover:border-indigo-500"
                      >
                        #{m.id}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
          </>
        }
        main={
          <>
            <ProgressCard report={report} />
            <PhotosCard report={report} history={history.data} />
            <ActivityCard report={report} history={history.data} isLoading={history.isLoading} />
          </>
        }
        aside={
          <>
            {unassigned ? (
              <SuggestionCard
                query={suggestion}
                isAssigning={assign.isPending}
                onAssign={(workerId) => assign.mutate({ workerId, priority: report.priority })}
                onChoose={() => setAssigning(true)}
              />
            ) : (
              <ResponsibleCard report={report} title="Assignment" />
            )}
            <LocationCard report={report} />
          </>
        }
      />

      <AssignDialog
        report={report}
        isOpen={assigning}
        isSaving={assign.isPending}
        suggestion={{
          departmentId: suggestion.data?.departmentId ? String(suggestion.data.departmentId) : undefined,
          workerId: suggestion.data?.suggestedWorker ? String(suggestion.data.suggestedWorker.workerId) : undefined,
        }}
        onClose={() => setAssigning(false)}
        onAssign={(payload) => assign.mutate(payload)}
      />
      <StatusDialog report={report} status={nextStatus} onClose={() => setNextStatus(null)} onDone={refresh} />
    </>
  );
};

const NOTICE = {
  amber: 'border-amber-200 bg-amber-50 text-amber-900',
  indigo: 'border-indigo-200 bg-indigo-50 text-indigo-900',
};

/** A coloured box for something that needs a look. */
const Notice: React.FC<
  React.PropsWithChildren<{ tone: keyof typeof NOTICE; icon: typeof Layers; title: string }>
> = ({ tone, icon: Icon, title, children }) => (
  <div className={cn('flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed', NOTICE[tone])}>
    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <div className="min-w-0 space-y-1">
      <p className="text-sm font-bold">{title}</p>
      {children}
    </div>
  </div>
);

type AutoRoute = Awaited<ReturnType<typeof aiService.autoRoute>>;

/**
 * The worker the server suggests. One click gives them the job; another one
 * can be chosen too.
 */
const SuggestionCard: React.FC<{
  query: { data?: AutoRoute; isLoading: boolean };
  isAssigning: boolean;
  onAssign: (workerId: string) => void;
  onChoose: () => void;
}> = ({ query, isAssigning, onAssign, onChoose }) => {
  const worker = query.data?.suggestedWorker;
  return (
    <SectionCard title="Suggested Worker" icon={UserCheck} className="border-teal-200 bg-teal-50/40">
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : worker ? (
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-3">
            <Avatar name={worker.workerName} role="worker" />
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-slate-900">{worker.workerName}</p>
              <p className="text-slate-600">
                {query.data?.departmentName}, {plural(worker.openAssignments, 'open job')}
              </p>
            </div>
          </div>
          <p className="leading-relaxed text-slate-600">
            Matches the category, and compares well on current workload and jobs finished on time.
          </p>
          <div className="space-y-2">
            <Button className="w-full" isLoading={isAssigning} onClick={() => onAssign(String(worker.workerId))}>
              Assign {worker.workerName}
            </Button>
            <Button variant="outline" className="w-full" onClick={onChoose}>
              Choose Someone Else
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            {query.data?.departmentName
              ? `Nobody in ${query.data.departmentName} is free to take this.`
              : 'No department matches this category.'}
          </p>
          <Button variant="outline" className="w-full" onClick={onChoose}>
            Choose a Worker
          </Button>
        </div>
      )}
    </SectionCard>
  );
};

/** Asks for a note before the status changes. A rejection needs a reason. */
const StatusDialog: React.FC<{
  report: Report;
  status: ReportStatus | null;
  onClose: () => void;
  onDone: () => void;
}> = ({ report, status, onClose, onDone }) => {
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const close = () => {
    setNote('');
    setError(undefined);
    onClose();
  };
  const save = useMutation({
    mutationFn: (next: ReportStatus) =>
      reportService.updateReportStatus(report.id, { status: next, note: note.trim() || undefined }),
    onSuccess: (updated) => {
      toast.success(`This report is now "${STATUS_DETAILS[updated.status].label}".`);
      onDone();
      close();
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });
  if (!status) return null;
  const reject = status === 'rejected';

  return (
    <Modal
      isOpen
      onClose={close}
      size="sm"
      title={reject ? 'Reject this report?' : `Change status to "${STATUS_DETAILS[status].label}"`}
      description="The person who reported it will be told, and will see your note."
    >
      <Textarea
        label={reject ? 'Reason' : 'Note'}
        optional={!reject}
        required={reject}
        rows={3}
        maxLength={1000}
        value={note}
        error={error}
        onChange={(e) => {
          setNote(e.target.value);
          setError(undefined);
        }}
      />
      <div className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={close} disabled={save.isPending}>Cancel</Button>
        {reject ? (
          <HoldButton
            canStart={() => {
              if (note.trim()) return true;
              setError('Give a reason, so the person who reported it understands.');
              return false;
            }}
            onConfirm={() => save.mutate(status)}
            isLoading={save.isPending}
          >
            Hold to reject
          </HoldButton>
        ) : (
          <Button onClick={() => save.mutate(status)} isLoading={save.isPending}>Update Status</Button>
        )}
      </div>
    </Modal>
  );
};
