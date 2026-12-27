/**
 * One report, for a citizen. Their own: withdraw it before anybody has looked
 * at it, reopen it when it was not really fixed, rate the repair. Somebody
 * else's: support it with a vote.
 */
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, RotateCcw, ThumbsUp, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { reportService } from '@/services/report-service';
import { reviewService } from '@/services/review-service';
import { parseApiError } from '@/lib/api-errors';
import { formatDate, plural } from '@/lib/formatters';
import { canReopenReport, canUpvoteReport, canWithdrawReport } from '@/lib/permissions';
import { Report } from '@/types/report';
import {
  ActivityCard, DetailError, DetailLayout, DetailSkeleton, findResolutionNote, LocationCard, PhotosCard,
  ProgressCard, ReportHeaderCard, ResolutionBox, ResponsibleCard, SubmittedAt, useReportHistory,
} from '@/components/reports/report-sections';
import { Button } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { Modal } from '@/components/ui/modal';
import { SectionCard } from '@/components/ui/section-card';
import { SkeletonHandoff } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

export const CitizenReportDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['report-detail', id],
    queryFn: () => reportService.getReportById(id as string),
    enabled: Boolean(id),
  });

  if (error && !report) {
    return <DetailError error={error} backHref="/citizen/reports" backLabel="Return to My Reports" onRetry={refetch} />;
  }
  return (
    <SkeletonHandoff loading={isLoading} label="Loading the report" skeleton={<DetailSkeleton />}>
      {report && <ReportDetail report={report} />}
    </SkeletonHandoff>
  );
};

/** The page once the report is loaded. */
const ReportDetail: React.FC<{ report: Report }> = ({ report }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const history = useReportHistory(report.id);
  const [reopening, setReopening] = useState(false);
  const mine = user?.id === report.citizenId;
  const votes = report.upvotesCount;

  const upvote = useMutation({
    mutationFn: () => reportService.toggleUpvote(report.id),
    onSuccess: (vote) => {
      queryClient.setQueryData<Report>(['report-detail', String(report.id)], (old) => (old ? { ...old, ...vote } : old));
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const withdraw = useMutation({
    mutationFn: () => reportService.deleteReport(report.id),
    onSuccess: () => {
      toast.success('Your report has been withdrawn.');
      queryClient.invalidateQueries({ queryKey: ['citizen-reports'] });
      queryClient.invalidateQueries({ queryKey: ['map-reports'] });
      navigate('/citizen/reports', { replace: true });
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <>
      <DetailLayout
        breadcrumbs={[
          { label: 'Citizen Portal', href: '/citizen/dashboard' },
          mine ? { label: 'My Reports', href: '/citizen/reports' } : { label: 'Issue Map', href: '/citizen/map' },
          { label: `Report #${report.id}` },
        ]}
        header={
          <ReportHeaderCard
            report={report}
            actions={
              canUpvoteReport(user, report) ? (
                <Button
                  variant={report.hasUpvoted ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => upvote.mutate()}
                  isLoading={upvote.isPending}
                  aria-pressed={Boolean(report.hasUpvoted)}
                  leftIcon={<ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {report.hasUpvoted ? 'Upvoted' : 'Upvote'}
                  <span className="tabular-nums">({votes})</span>
                </Button>
              ) : votes > 0 ? (
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <ThumbsUp className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  {plural(votes, 'neighbor')} upvoted this
                </span>
              ) : undefined
            }
            footer={<SubmittedAt report={report} />}
          >
            {report.status === 'resolved' && (
              <ResolutionBox title="The field team marked this as resolved" note={findResolutionNote(history.data)}>
                {canReopenReport(user, report) && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => setReopening(true)}
                  >
                    It is not fixed
                  </Button>
                )}
              </ResolutionBox>
            )}
          </ReportHeaderCard>
        }
        main={
          <>
            <ProgressCard report={report} />
            <PhotosCard report={report} history={history.data} />
            {mine && report.status === 'resolved' && report.assignedWorkerId && <RatingCard reportId={report.id} />}
            <ActivityCard report={report} history={history.data} isLoading={history.isLoading} />
          </>
        }
        aside={
          <>
            <LocationCard report={report} />
            <ResponsibleCard report={report} />
            {canWithdrawReport(user, report) && (
              <SectionCard title="Withdraw Report" icon={Trash2}>
                <p className="mb-4 text-xs leading-relaxed text-slate-600">
                  Sent by mistake? You can withdraw a report until someone starts reviewing it. This cannot be undone.
                </p>
                <HoldButton
                  onConfirm={() => withdraw.mutate()}
                  isLoading={withdraw.isPending}
                  icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                  className="w-full"
                >
                  Hold to withdraw
                </HoldButton>
              </SectionCard>
            )}
          </>
        }
      />
      <ReopenDialog report={report} isOpen={reopening} onClose={() => setReopening(false)} />
    </>
  );
};

/** Asks what is still wrong before a finished report is opened again. */
const ReopenDialog: React.FC<{ report: Report; isOpen: boolean; onClose: () => void }> = ({
  report, isOpen, onClose,
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const reopen = useMutation({
    mutationFn: () => reportService.updateReportStatus(report.id, { status: 'reopened', note: note.trim() }),
    onSuccess: () => {
      toast.success('Thank you. The city will take another look.', 'Report reopened');
      for (const key of ['report-detail', 'report-history', 'citizen-reports', 'map-reports']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="What is still wrong?"
      description="This goes to the city with your original report."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) setError('Please say what still needs fixing.');
          else reopen.mutate();
        }}
      >
        <Textarea
          label="What you see now"
          rows={4}
          maxLength={1000}
          value={note}
          error={error}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
        />
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={reopen.isPending}>Reopen Report</Button>
        </div>
      </form>
    </Modal>
  );
};

const SCALE = [
  { value: '1', label: 'Poor' },
  { value: '2', label: 'Fair' },
  { value: '3', label: 'OK' },
  { value: '4', label: 'Good' },
  { value: '5', label: 'Great' },
];

/** One to five for a finished repair. It can be changed later. */
const RatingCard: React.FC<{ reportId: string }> = ({ reportId }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const { data: saved } = useQuery({
    queryKey: ['my-review', String(reportId)],
    queryFn: () => reviewService.getMine(reportId),
  });

  useEffect(() => {
    if (!saved) return;
    setRating(String(saved.rating));
    setComment(saved.comment ?? '');
  }, [saved]);

  const submit = useMutation({
    mutationFn: () => reviewService.submit(reportId, Number(rating), comment.trim()),
    onSuccess: () => {
      toast.success('Thank you, your rating is saved.');
      queryClient.invalidateQueries({ queryKey: ['my-review', String(reportId)] });
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <SectionCard title="Rate the Field Worker" icon={MessageSquare}>
      <p className="mb-3 text-xs text-slate-500">
        Ratings count toward the worker of the month.
        {saved && ` You rated this on ${formatDate(saved.updatedAt)}.`}
      </p>
      <Tabs label="Rating" value={rating} onChange={setRating} items={SCALE} className="flex w-full sm:inline-flex sm:w-auto" />
      <div className="mt-4">
        <Textarea
          label="Comment"
          optional
          rows={3}
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <Button className="mt-4" size="sm" disabled={!rating} isLoading={submit.isPending} onClick={() => submit.mutate()}>
        {saved ? 'Update Rating' : 'Submit Rating'}
      </Button>
    </SectionCard>
  );
};
