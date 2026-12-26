import React from 'react';
import { User } from '@/types/auth';
import { roleDetails } from '@/lib/constants';
import { formatDate } from '@/lib/formatters';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

/** Who is signed in: picture, name, role and when they joined. */
export const AccountSummary: React.FC<{ user: User }> = ({ user }) => (
  <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
    <Avatar name={user.fullName} src={user.avatarUrl} role={user.role} size="xl" showBorder />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="break-words text-lg font-bold text-slate-900">{user.fullName}</h2>
        <Badge size="sm" className={roleDetails(user).badgeClass}>{roleDetails(user).label}</Badge>
      </div>
      <p className="mt-0.5 break-all text-xs text-slate-500">{user.email}</p>
    </div>
    <dl className="flex flex-wrap gap-x-8 gap-y-3 text-xs">
      {(user.hospitalName || user.departmentName) && (
        <div>
          <dt className="text-slate-500">{user.hospitalName ? 'Hospital' : 'Department'}</dt>
          <dd className="mt-0.5 font-semibold text-slate-800">{user.hospitalName ?? user.departmentName}</dd>
        </div>
      )}
      <div>
        <dt className="text-slate-500">Member since</dt>
        <dd className="mt-0.5 font-semibold text-slate-800">{formatDate(user.createdAt)}</dd>
      </div>
    </dl>
  </Card>
);
