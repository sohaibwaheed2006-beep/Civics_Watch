import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Pencil, Search, UserPlus, XCircle } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useToast } from '@/hooks/use-toast';
import { departmentService } from '@/services/department-service';
import { userService } from '@/services/user-service';
import { parseApiError } from '@/lib/api-errors';
import { ROLE_DETAILS } from '@/lib/constants';
import { formatDate } from '@/lib/formatters';
import { scrollToTop } from '@/lib/scroll-engine';
import { cn } from '@/lib/utils';
import { createWorkerSchema, CreateWorkerFormData } from '@/schemas/user-schema';
import { Role } from '@/types/auth';
import { UpdateUserPayload, UserListItem } from '@/types/user';
import { Pagination } from '@/components/data-display/pagination';
import { TABLE_HEAD, TableCard, TH } from '@/components/reports/report-table';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FIELD_CLASS } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { Input } from '@/components/ui/input';
import { ConfirmationDialog, Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import { RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';

const PAGE_SIZE = 12;

const useDepartments = () =>
  useQuery({ queryKey: ['departments'], queryFn: () => departmentService.getDepartments() });

export const AdminUsersPage: React.FC = () => {
  const { user: me } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<UserListItem | null>(null);
  const [suspending, setSuspending] = useState<UserListItem | null>(null);
  const query = useDebounce(search.trim(), 300);

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['users', query, role, page],
    queryFn: () => userService.getUsers({ search: query, role, page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const users = data?.data ?? [];
  const { data: departments = [] } = useDepartments();
  const departmentOf = (u: UserListItem) =>
    u.departmentName ?? departments.find((d) => String(d.id) === String(u.departmentId))?.name;

  const setActive = useMutation({
    mutationFn: (u: UserListItem) => userService.updateUser(u.id, { isActive: !u.isActive }),
    onSuccess: (u) => {
      toast.success(u.isActive ? `${u.fullName} can sign in again.` : `${u.fullName} can no longer sign in.`);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setSuspending(null);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const controls = (u: UserListItem) => {
    const self = String(u.id) === String(me?.id);
    return (
      <>
        <Switch
          label={`${u.fullName} can sign in`}
          checked={u.isActive}
          disabled={self || setActive.isPending}
          onChange={() => (u.isActive ? setSuspending(u) : setActive.mutate(u))}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={self}
          onClick={() => setEditing(u)}
          leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
          aria-label={`Edit ${u.fullName}`}
          title={self ? 'You cannot change your own role' : undefined}
        >
          Edit
        </Button>
      </>
    );
  };
  const nameOf = (u: UserListItem) => (
    <>
      {u.fullName}
      {String(u.id) === String(me?.id) && <span className="font-normal text-slate-500"> (you)</span>}
    </>
  );
  const status = (u: UserListItem) => (
    <Badge variant={u.isActive ? 'success' : 'danger'} size="sm">
      {u.isActive ? (
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      ) : (
        <XCircle className="h-3 w-3" aria-hidden="true" />
      )}
      {u.isActive ? 'Active' : 'Suspended'}
    </Badge>
  );
  const roleBadge = (u: UserListItem) => (
    <Badge size="sm" className={ROLE_DETAILS[u.role].badgeClass}>{ROLE_DETAILS[u.role].label}</Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'User Directory' }]}
        title="User Directory"
        description="Citizens, field workers and administrators, and who is allowed to sign in."
        actions={
          <Button onClick={() => setAdding(true)} leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}>
            Add Field Worker
          </Button>
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
        <div role="search" className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Search users"
            placeholder="Search by name or email address"
            className={cn(FIELD_CLASS, 'h-11 pl-10 sm:h-10')}
          />
        </div>
        <Tabs
          label="Role"
          size="sm"
          value={role}
          onChange={(next) => {
            setRole(next);
            setPage(1);
          }}
          className="overflow-x-auto"
          items={[
            { value: 'all', label: 'All Roles' },
            { value: 'citizen', label: 'Citizens' },
            { value: 'worker', label: 'Workers' },
            { value: 'admin', label: 'Admins' },
          ]}
        />
      </div>

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading users" skeleton={<RowsSkeleton rows={8} />}>
          {users.length === 0 ? (
            <EmptyState title="Nobody matches" description="Try another name, email or role." />
          ) : (
            <div aria-busy={isPlaceholderData} className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}>
              <TableCard className="hidden md:block">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Users</caption>
                  <thead className={TABLE_HEAD}>
                    <tr>
                      <TH>User</TH>
                      <TH>Role</TH>
                      <TH className="hidden xl:table-cell">Department</TH>
                      <TH className="hidden xl:table-cell">Phone</TH>
                      <TH>Status</TH>
                      <TH className="hidden lg:table-cell">Joined</TH>
                      <TH className="text-right">Actions</TH>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {users.map((u) => (
                      <tr key={u.id} className="transition-colors hover:bg-slate-50">
                        <td className="w-full max-w-0 px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={u.fullName} src={u.avatarUrl} role={u.role} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">{nameOf(u)}</p>
                              <p className="truncate text-2xs text-slate-500">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">{roleBadge(u)}</td>
                        <td className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">{departmentOf(u) ?? '\u2013'}</td>
                        <td className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">{u.phone || '\u2013'}</td>
                        <td className="whitespace-nowrap px-4 py-3">{status(u)}</td>
                        <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">{formatDate(u.createdAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="flex items-center justify-end gap-3">{controls(u)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableCard>

              <ul
                aria-label="Users"
                className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:hidden"
              >
                {users.map((u) => (
                  <li key={u.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.fullName} src={u.avatarUrl} role={u.role} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{nameOf(u)}</p>
                        <p className="truncate text-xs text-slate-500">{u.email}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {roleBadge(u)}
                      {status(u)}
                      <span className="ml-auto flex items-center gap-3">{controls(u)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Pagination
            currentPage={page}
            totalPages={data?.totalPages ?? 1}
            totalItems={data?.total}
            pageSize={PAGE_SIZE}
            onPageChange={(next) => {
              setPage(next);
              scrollToTop();
            }}
          />
        </SkeletonHandoff>
      )}

      <AddWorkerDialog isOpen={adding} onClose={() => setAdding(false)} />
      <EditUserDialog target={editing} onClose={() => setEditing(null)} />
      <ConfirmationDialog
        isOpen={Boolean(suspending)}
        onClose={() => setSuspending(null)}
        onConfirm={() => {
          if (suspending) setActive.mutate(suspending);
        }}
        title={`Suspend ${suspending?.fullName ?? 'this person'}?`}
        description="They will not be able to sign in until you turn the account back on. Nothing they sent in is deleted."
        confirmText="Hold to suspend"
        variant="danger"
        isLoading={setActive.isPending}
      />
    </div>
  );
};

const AddWorkerDialog: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: departments = [] } = useDepartments();
  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateWorkerFormData>({ resolver: zodResolver(createWorkerSchema) });

  useEffect(() => {
    if (isOpen) reset({ fullName: '', email: '', password: '', phone: '', departmentId: '' });
  }, [isOpen, reset]);

  const onSubmit = async (data: CreateWorkerFormData) => {
    try {
      const worker = await userService.createWorker({ ...data, phone: data.phone || undefined });
      toast.success(`${worker.fullName} can sign in with the password you set.`, 'Worker added');
      for (const key of ['users', 'workers', 'departments']) queryClient.invalidateQueries({ queryKey: [key] });
      onClose();
    } catch (err) {
      setError('email', { message: parseApiError(err).message });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Field Worker" description="Give them the email and password so they can sign in.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full Name" required autoComplete="off" error={errors.fullName?.message} {...register('fullName')} />
        <Input label="Email Address" required type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput
            label="Temporary Password"
            required
            autoComplete="new-password"
            helperText="At least 8 characters"
            error={errors.password?.message}
            {...register('password')}
          />
          <Input label="Contact Phone" type="tel" optional autoComplete="off" error={errors.phone?.message} {...register('phone')} />
        </div>
        <Select label="Department" required error={errors.departmentId?.message} {...register('departmentId')}>
          <option value="">Choose a department</option>
          {departments.filter((d) => d.isActive).map((d) => (
            <option key={d.id} value={String(d.id)}>{d.name}</option>
          ))}
        </Select>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isSubmitting}>Add Worker</Button>
        </div>
      </form>
    </Modal>
  );
};

const EditUserDialog: React.FC<{ target: UserListItem | null; onClose: () => void }> = ({ target, onClose }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: departments = [] } = useDepartments();
  const [role, setRole] = useState<Role>('citizen');
  const [departmentId, setDepartmentId] = useState('');

  useEffect(() => {
    if (!target) return;
    setRole(target.role);
    setDepartmentId(target.departmentId ? String(target.departmentId) : '');
  }, [target]);

  const save = useMutation({
    mutationFn: (payload: UpdateUserPayload) => userService.updateUser(target!.id, payload),
    onSuccess: (u) => {
      toast.success(`${u.fullName} has been updated.`);
      for (const key of ['users', 'workers', 'departments']) queryClient.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <Modal isOpen={Boolean(target)} onClose={onClose} size="sm" title={target?.fullName} description={target?.email}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ role, departmentId: role === 'worker' ? departmentId : undefined });
        }}
      >
        <Select label="Role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {(Object.keys(ROLE_DETAILS) as Role[]).map((r) => (
            <option key={r} value={r}>{ROLE_DETAILS[r].label}</option>
          ))}
        </Select>
        {role === 'worker' && (
          <Select label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">Choose a department</option>
            {departments.filter((d) => d.isActive || String(d.id) === departmentId).map((d) => (
              <option key={d.id} value={String(d.id)}>{d.name}</option>
            ))}
          </Select>
        )}
        {role === 'admin' && target?.role !== 'admin' && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            Administrators can change every report, user and department.
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={save.isPending} disabled={role === 'worker' && !departmentId}>Save Changes</Button>
        </div>
      </form>
    </Modal>
  );
};
