/**
 * The admin writes to everybody, to all citizens or to all workers. It
 * appears in the app and as a pop-up, and as an email if that is ticked.
 */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Send, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { announcementService } from '@/services/announcement-service';
import { parseApiError } from '@/lib/api-errors';
import { formatDateTime, plural } from '@/lib/formatters';
import { emergencyPath } from '@/lib/navigation';
import { AnnouncementFormData, announcementSchema } from '@/schemas/announcement-schema';
import { Announcement, AnnouncementSetup, Audience } from '@/types/announcement';
import { Pagination } from '@/components/data-display/pagination';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { HoldButton } from '@/components/ui/hold-button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import { RowsSkeleton, Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AdminLocked } from './admin-locked';
import { EmailProgressBar } from './email-progress';

const KEY = 'announcements';
const PAGE_SIZE = 5;
const EMPTY: AnnouncementFormData = { title: '', message: '', audience: 'everyone', byEmail: false };

const AUDIENCES: Record<Audience, string> = {
  everyone: 'Everybody',
  citizens: 'All citizens',
  workers: 'All workers and hospitals',
};

/**
 * One change to an announcement: does it, says how it went and loads the list
 * again.
 */
function useAnnouncementChange<T>(change: (value: T) => Promise<Announcement>, done: (result: Announcement) => string) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (result) => toast.success(done(result)),
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/**
 * The form. It says how many people will get it, and is sent by holding the
 * button.
 */
const AnnouncementForm: React.FC<{ setup: AnnouncementSetup }> = ({ setup }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof AnnouncementFormData, string>>>({});
  const set = (change: Partial<AnnouncementFormData>) => setForm((now) => ({ ...now, ...change }));
  const send = useAnnouncementChange(announcementService.send, ({ notified }) => `${plural(notified, 'person', 'people')} got it in the app.`);

  const { people = 0, emails = 0 } = setup.audiences.find((a) => a.audience === form.audience) ?? {};
  // Checked as the press starts, so nobody holds the button for nothing.
  const isComplete = () => {
    const result = announcementSchema.safeParse(form);
    const found: typeof errors = {};
    for (const issue of result.success ? [] : result.error.issues) {
      found[issue.path[0] as keyof AnnouncementFormData] ??= issue.message;
    }
    setErrors(found);
    return result.success;
  };

  return (
    <SectionCard
      title="Write an announcement"
      icon={Megaphone}
      description="It shows under the bell, and pops up on phones and computers where pop-ups are switched on."
    >
      <div className="space-y-4">
        <Input
          label="Title"
          required
          maxLength={100}
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          error={errors.title}
          placeholder="For example: Clean-up day on Sunday"
        />
        <Textarea
          label="Message"
          required
          rows={5}
          maxLength={1000}
          value={form.message}
          onChange={(e) => set({ message: e.target.value })}
          error={errors.message}
          placeholder="What happens, where and when, and what people should do."
          helperText={`${form.message.length} of 1000 letters`}
        />
        <Select
          label="Who gets it"
          required
          value={form.audience}
          onChange={(e) => set({ audience: e.target.value as Audience })}
          options={setup.audiences.map(({ audience, people: count }) => ({
            value: audience,
            label: `${AUDIENCES[audience]} (${count})`,
          }))}
        />
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <Switch
            label="Also send it by email"
            showLabel
            checked={form.byEmail}
            disabled={!setup.emailsReady}
            onChange={(byEmail) => set({ byEmail })}
          />
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {setup.emailsReady
              ? `Goes to ${plural(emails, 'email address', 'email addresses')}. Gmail allows about 500 emails a day, and disaster alerts need them too, so use it for what everybody must know.`
              : 'Emails are not set up on this server.'}
          </p>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600">
            For a flood, an earthquake or another disaster, use{' '}
            <Link to={emergencyPath('admin')} className="font-semibold text-teal-700 hover:underline">Emergency Control</Link>.
          </p>
          <HoldButton
            tone="primary"
            canStart={isComplete}
            disabled={setup.needsOwnPassword}
            isLoading={send.isPending}
            icon={<Send className="h-4 w-4" aria-hidden="true" />}
            onConfirm={() => send.mutate(announcementSchema.parse(form), { onSuccess: () => setForm(EMPTY) })}
          >
            Hold to send to {plural(people, 'person', 'people')}
          </HoldButton>
        </div>
      </div>
    </SectionCard>
  );
};

/** One that was sent: how far the emails are, and a way to take it back. */
const SentAnnouncement: React.FC<{ item: Announcement; locked: boolean }> = ({ item, locked }) => {
  const withdraw = useAnnouncementChange(announcementService.withdraw, () => 'It is gone from everybody’s notifications.');
  const resume = useAnnouncementChange(announcementService.resumeEmails, () => 'The remaining emails go out now.');
  const isBack = item.withdrawnAt !== null;
  return (
    <li className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="min-w-0 break-words text-base font-semibold leading-snug text-slate-900">{item.title}</h3>
        <span className="flex flex-wrap gap-1.5">
          <Badge size="sm" variant="outline">{AUDIENCES[item.audience]}</Badge>
          {isBack && <Badge size="sm">Taken back</Badge>}
        </span>
      </div>
      <p className="mt-2 max-w-4xl whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{item.message}</p>
      <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
        <Users className="mt-px h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
        <span>
          Sent {formatDateTime(item.createdAt)} to {plural(item.notified, 'person', 'people')} in the app
          {item.emailStatus === 'off' && ', without email'}.
        </span>
      </p>
      {item.emailStatus !== 'off' && (
        <div className="mt-4">
          <EmailProgressBar
            progress={item}
            onResume={isBack ? undefined : () => resume.mutate(item.id)}
            isResuming={resume.isPending}
            locked={locked}
          />
        </div>
      )}
      {!isBack && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
          <HoldButton size="sm" disabled={locked} onConfirm={() => withdraw.mutate(item.id)} isLoading={withdraw.isPending}>
            Hold to take it back
          </HoldButton>
          <p className="text-xs text-slate-500">Removes it from the app.{item.emailStatus !== 'off' && ' Emails that have left stay.'}</p>
        </div>
      )}
    </li>
  );
};

/** News an administrator sends by hand. Disasters have their own page. */
export const AdminAnnouncementsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const setup = useQuery({ queryKey: [KEY, 'setup'], queryFn: announcementService.getSetup });
  const sent = useQuery({
    queryKey: [KEY, 'list', page],
    queryFn: () => announcementService.list(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
    // While emails go out the numbers change every few seconds.
    refetchInterval: (query) => (query.state.data?.data.some((a) => a.emailStatus === 'sending') ? 4000 : 30000),
  });
  const locked = setup.data?.needsOwnPassword ?? true;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Announcements' }]}
        title="Announcements"
        description="Tell people about something in the community: an event, a closed road, no water tomorrow."
      />
      {setup.isError ? (
        <ErrorPanel onRetry={setup.refetch} />
      ) : (
        <SkeletonHandoff loading={setup.isLoading} label="Loading the form" skeleton={<Skeleton className="h-[30rem] rounded-2xl" />}>
          {setup.data && (
            <div className="space-y-6">
              {locked && (
                <AdminLocked
                  demo="Look at everything here. Sending an announcement to real people needs a real administrator."
                  examplePassword="Until you change it, you cannot send announcements."
                />
              )}
              <AnnouncementForm setup={setup.data} />
            </div>
          )}
        </SkeletonHandoff>
      )}

      <section aria-labelledby="sent-title" className="space-y-4">
        <h2 id="sent-title" className="text-base font-semibold text-slate-900">Sent so far</h2>
        {sent.isError ? (
          <ErrorPanel onRetry={sent.refetch} />
        ) : (
          <SkeletonHandoff loading={sent.isLoading} label="Loading announcements" skeleton={<RowsSkeleton rows={3} />}>
            {!sent.data?.data.length ? (
              <EmptyState icon={Megaphone} title="No announcement so far" description="What you send shows up here, with how far its emails are." />
            ) : (
              <div className="space-y-4">
                <ul className="space-y-4">
                  {sent.data.data.map((item) => <SentAnnouncement key={item.id} item={item} locked={locked} />)}
                </ul>
                <Pagination
                  currentPage={page}
                  totalPages={sent.data.totalPages}
                  totalItems={sent.data.total}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </div>
            )}
          </SkeletonHandoff>
        )}
      </section>
    </div>
  );
};
