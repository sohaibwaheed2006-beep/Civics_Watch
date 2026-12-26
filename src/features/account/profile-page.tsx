import React from 'react';
import { SunMoon } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { AccountSummary } from './account-summary';
import { ChangePasswordCard } from './change-password-form';
import { ProfileForm } from './profile-form';
import { SignOutButton } from './sign-out-button';

/** Account page for citizens and field workers. */
export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;
  const worker = user.role === 'worker';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: worker ? 'Worker Portal' : 'Citizen Portal', href: `/${user.role}/dashboard` },
          { label: worker ? 'Technician Profile' : 'Profile & Settings' },
        ]}
        title={worker ? 'Technician Profile' : 'Account & Settings'}
        description="Your details, how the site looks and your password."
        actions={<SignOutButton />}
      />
      <AccountSummary user={user} />
      <ProfileForm />
      <SectionCard title="Appearance" icon={SunMoon} description="Applies to this browser only.">
        <ThemeToggle showLabel />
      </SectionCard>
      <ChangePasswordCard />
    </div>
  );
};
