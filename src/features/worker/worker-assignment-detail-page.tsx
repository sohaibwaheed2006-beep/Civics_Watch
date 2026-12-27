/**
 * One job, for the worker who has it: where it is, start it, and finish it
 * with a note and a photo.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, Navigation, Wrench, X } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { reportService } from '@/services/report-service';
import { parseApiError } from '@/lib/api-errors';
import { prepareImageForUpload } from '@/lib/image';
import { directionsUrl } from '@/lib/navigation';
import { canUpdateWorkStatus, getPermittedStatusTransitions } from '@/lib/permissions';
import { Report } from '@/types/report';
import {
  ActivityCard, DetailError, DetailLayout, DetailSkeleton, findResolutionNote, LocationCard, PhotosCard,
  ProgressCard, ReportHeaderCard, ResolutionBox, SubmittedAt, useReportHistory,
} from '@/components/reports/report-sections';
import { Button, buttonClasses } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { Magnetic } from '@/components/ui/magnetic';
import { Modal } from '@/components/ui/modal';
import { SkeletonHandoff } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

export const WorkerAssignmentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['report-detail', id],
    queryFn: () => reportService.getReportById(id as string),
    enabled: Boolean(id),
  });

  if (error && !report) {
    return (
      <DetailError
        error={error}
        backHref="/worker/assignments"
        backLabel="Back to Work Orders"
        forbiddenMessage="It belongs to another department and is not assigned to you."
        onRetry={refetch}
      />
    );
  }
  return (
    <SkeletonHandoff loading={isLoading} label="Loading the work order" skeleton={<DetailSkeleton />}>
      {report && <JobDetail report={report} />}
    </SkeletonHandoff>
  );
};

/** The page once the job is loaded. */
const JobDetail: React.FC<{ report: Report }> = ({ report }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const history = useReportHistory(report.id);
  const [finishing, setFinishing] = useState(false);
  const mine = canUpdateWorkStatus(user, report);
  const next = mine ? getPermittedStatusTransitions(user, report.status) : [];

  const refresh = () => {
    for (const key of ['report-detail', 'report-history', 'worker-jobs', 'map-reports']) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const start = useMutation({
    mutationFn: () => reportService.updateReportStatus(report.id, { status: 'in_progress' }),
    onSuccess: () => {
      toast.success('The person who reported this has been told you are on it.', 'Work started');
      refresh();
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <>
      <DetailLayout
        breadcrumbs={[
          { label: 'Worker Portal', href: '/worker/dashboard' },
          { label: 'My Work Orders', href: '/worker/assignments' },
          { label: `Order #${report.id}` },
        ]}
        header={
          <ReportHeaderCard
            report={report}
            idLabel="Order"
            actions={
              <a
                href={directionsUrl(report.latitude, report.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses('outline', 'sm')}
              >
                <Navigation className="h-4 w-4 text-teal-600" aria-hidden="true" />
                Driving Directions
              </a>
            }
            footer={<SubmittedAt report={report} />}
          >
            {!mine && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                This order is in your department but assigned to someone else, so you can only read it.
              </p>
            )}
            {next.includes('in_progress') && (
              <Magnetic className="w-full sm:w-auto">
                <Button
                  size="lg"
                  className="w-full sm:w-auto"
                  onClick={() => start.mutate()}
                  isLoading={start.isPending}
                  leftIcon={<Wrench className="h-5 w-5" aria-hidden="true" />}
                >
                  Start Work
                </Button>
              </Magnetic>
            )}
            {next.includes('resolved') && (
              <Magnetic className="w-full sm:w-auto">
                <Button
                  size="lg"
                  variant="success"
                  className="w-full sm:w-auto"
                  onClick={() => setFinishing(true)}
                  leftIcon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
                >
                  Mark Completed
                </Button>
              </Magnetic>
            )}
            {report.status === 'resolved' && (
              <ResolutionBox title="Work completed and logged" note={findResolutionNote(history.data)} />
            )}
          </ReportHeaderCard>
        }
        main={
          <>
            <ProgressCard report={report} />
            <PhotosCard report={report} history={history.data} />
            <ActivityCard report={report} history={history.data} isLoading={history.isLoading} />
          </>
        }
        aside={<LocationCard report={report} directions />}
      />
      <FinishDialog report={report} isOpen={finishing} onClose={() => setFinishing(false)} onDone={refresh} />
    </>
  );
};

const MAX_PHOTO = 5 * 1024 * 1024;

/** What was done, and a photo of the result. */
const FinishDialog: React.FC<{
  report: Report;
  isOpen: boolean;
  onClose: () => void;
  onDone: () => void;
}> = ({ report, isOpen, onClose, onDone }) => {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  // Set once the photo is on the server, so a retry does not send it twice.
  const uploaded = useRef(false);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [noteError, setNoteError] = useState<string>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const pick = async (original: File) => {
    setError(null);
    const file = await prepareImageForUpload(original);
    if (file.size > MAX_PHOTO) {
      setError('That photo is larger than 5 MB. Choose a smaller one.');
      return;
    }
    uploaded.current = false;
    setPhoto({ file, url: URL.createObjectURL(file) });
  };

  const finish = useMutation({
    mutationFn: async () => {
      if (photo && !uploaded.current) {
        await reportService.uploadPhoto(report.id, photo.file);
        uploaded.current = true;
      }
      return reportService.updateReportStatus(report.id, { status: 'resolved', note: note.trim() });
    },
    onSuccess: () => {
      toast.success('The person who reported this has been told it is fixed.', 'Work order completed');
      onDone();
      onClose();
    },
    onError: (err) => setError(parseApiError(err).message),
  });

  // Checked as the press starts, so nobody holds the button for nothing.
  const canStart = () => {
    setError(null);
    if (note.trim()) return true;
    setNoteError('Say what you did, so the person who reported it knows.');
    noteRef.current?.focus();
    return false;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Complete Work Order"
      description="Your note and photo go to the person who reported it."
    >
      <div className="space-y-4">
        <Textarea
          ref={noteRef}
          label="What did you do?"
          required
          rows={4}
          maxLength={1000}
          placeholder="Filled and compacted the hole, swept the road."
          value={note}
          error={noteError}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteError(undefined);
          }}
        />

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">
            Photo of the finished work <span className="font-normal text-slate-500">(optional)</span>
          </p>
          {photo ? (
            <div className="relative overflow-hidden rounded-xl border border-slate-200">
              <img src={photo.url} alt="The finished work" className="max-h-64 w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="Remove photo"
                className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink-950/75 text-white hover:bg-ink-950"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => fileRef.current?.click()}
                leftIcon={<Camera className="h-4 w-4 text-teal-600" aria-hidden="true" />}
              >
                Add a Photo
              </Button>
              <p className="mt-1.5 text-xs text-slate-500">
                Without a photo of the repair, an administrator may ask to check the site.
              </p>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            aria-label="Photo of the finished work"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void pick(file);
            }}
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-900">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={finish.isPending}>Cancel</Button>
          <HoldButton
            tone="success"
            canStart={canStart}
            onConfirm={() => finish.mutate()}
            isLoading={finish.isPending}
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          >
            Hold to complete
          </HoldButton>
        </div>
      </div>
    </Modal>
  );
};
