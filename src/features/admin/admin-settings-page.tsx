/**
 * The admin's own details, password and appearance, and whether the server
 * answers.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Server, SunMoon } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { API_BASE_URL } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { AccountSummary } from '@/features/account/account-summary';
import { ChangePasswordCard } from '@/features/account/change-password-form';
import { ProfileForm } from '@/features/account/profile-form';
import { SignOutButton } from '@/features/account/sign-out-button';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';

interface Health {
  version: string;
  environment: string;
}

export const AdminSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const server = new URL(API_BASE_URL, window.location.origin);

  const health = useQuery({
    queryKey: ['server-health'],
    queryFn: async (): Promise<Health> => {
      const response = await fetch(new URL('/health', server), { cache: 'no-store' });
      if (!response.ok) throw new Error(`Health check answered ${response.status}`);
      return response.json();
    },
    retry: false,
    staleTime: 0,
  });
  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'System Settings' }]}
        title="System Administration & Settings"
        description="Your administrator account, how the site looks and whether the server is up."
        actions={<SignOutButton />}
      />
      <AccountSummary user={user} />
      <ProfileForm />
      <SectionCard title="Appearance" icon={SunMoon} description="Applies to this browser only.">
        <ThemeToggle showLabel />
      </SectionCard>
      <SectionCard
        title="Server Connection"
        icon={Server}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void health.refetch()}
            isLoading={health.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Check Again
          </Button>
        }
      >
        <dl className="space-y-2 text-xs">
          <Row label="Status">
            <span role="status" className="flex items-center gap-2 font-semibold">
              <span
                aria-hidden="true"
                className={cn(
                  'h-2 w-2 rounded-full',
                  health.isFetching ? 'bg-slate-400' : health.isSuccess ? 'bg-emerald-500' : 'bg-rose-600'
                )}
              />
              {health.isFetching ? 'Checking\u2026' : health.isSuccess ? 'Running' : 'Not answering'}
            </span>
          </Row>
          <Row label="Address"><span className="break-all font-mono">{server.origin}</span></Row>
          {health.data && <Row label="Version"><span className="font-mono">{health.data.version}</span></Row>}
        </dl>
      </SectionCard>
      <ChangePasswordCard />
    </div>
  );
};

const Row: React.FC<React.PropsWithChildren<{ label: string }>> = ({ label, children }) => (
  <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
    <dt className="font-medium text-slate-600">{label}</dt>
    <dd className="text-right text-slate-800">{children}</dd>
  </div>
);
