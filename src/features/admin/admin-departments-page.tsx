/**
 * The departments of the city. Each has a time in which its reports should be
 * fixed. A department can be switched off; it then takes no new reports.
 */
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Clock, LayoutGrid, List, Pencil, Plus, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { departmentService } from '@/services/department-service';
import { parseApiError } from '@/lib/api-errors';
import { getDepartmentCoverImage } from '@/lib/category-images';
import { formatHours, plural } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { departmentSchema, DepartmentFormData } from '@/schemas/department-schema';
import { Department } from '@/types/department';
import { TABLE_HEAD, TableCard, TH } from '@/components/reports/report-table';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { Input } from '@/components/ui/input';
import { ConfirmationDialog, Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { CardGridSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const GRID = 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3';

const DepartmentImage: React.FC<{ dept: Department; className?: string }> = ({ dept, className }) => (
  <img
    src={getDepartmentCoverImage(dept.name)}
    alt=""
    loading="lazy"
    onError={(e) => {
      e.currentTarget.style.visibility = 'hidden';
    }}
    className={className}
  />
);

export const AdminDepartmentsPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'grid' | 'table'>('grid');
  // `null` is closed, 'new' is the empty form.
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const [closing, setClosing] = useState<Department | null>(null);

  const { data: departments = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getDepartments(),
  });

  const setActive = useMutation({
    mutationFn: (dept: Department) => departmentService.updateDepartment(dept.id, { isActive: !dept.isActive }),
    onSuccess: (dept) => {
      toast.success(dept.isActive ? `${dept.name} is taking reports again.` : `${dept.name} no longer takes new reports.`);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      setClosing(null);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  // The switch and the Edit button, the same on cards and in the table.
  const controls = (dept: Department) => (
    <>
      <Switch
        label={`${dept.name} takes new reports`}
        checked={dept.isActive}
        disabled={setActive.isPending}
        onChange={() => (dept.isActive ? setClosing(dept) : setActive.mutate(dept))}
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => setEditing(dept)}
        leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
        aria-label={`Edit ${dept.name}`}
      >
        Edit
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Departments' }]}
        title="Municipal Departments"
        description="Each report goes to a department, which sets its deadline."
        actions={
          <>
            <Tabs
              label="Layout"
              size="sm"
              value={view}
              onChange={setView}
              items={[
                { value: 'grid', label: 'Cards', icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />, iconOnly: true },
                { value: 'table', label: 'Table', icon: <List className="h-4 w-4" aria-hidden="true" />, iconOnly: true },
              ]}
            />
            <Button onClick={() => setEditing('new')} leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
              Add Department
            </Button>
          </>
        }
      />

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading departments" skeleton={<CardGridSkeleton count={6} className={GRID} />}>
          {departments.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No departments yet"
              description="Add one so reports have somewhere to go."
              actionText="Add Department"
              onAction={() => setEditing('new')}
            />
          ) : view === 'grid' ? (
            <ul className={GRID}>
              {departments.map((dept) => (
                <li
                  key={dept.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:border-teal-300 hover:shadow-md dark:ring-1 dark:ring-inset dark:ring-edge"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                    <DepartmentImage
                      dept={dept}
                      className={cn(
                        'h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100',
                        !dept.isActive && 'grayscale'
                      )}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950/85 via-ink-950/10 to-transparent" />
                    <h2 className="absolute inset-x-4 bottom-3 text-base font-bold leading-snug text-white">{dept.name}</h2>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{dept.description || 'No description.'}</p>
                    <dl className="mt-auto grid grid-cols-2 gap-2 pt-4 text-xs">
                      <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                        <dt className="text-2xs text-slate-500">Standard Deadline</dt>
                        <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-800">
                          <Clock className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                          {formatHours(dept.defaultSlaHours)}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                        <dt className="text-2xs text-slate-500">Field Workers</dt>
                        <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-800">
                          <Users className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                          {plural(dept.workerCount ?? 0, 'worker')}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <span className={cn('mr-auto text-xs font-medium', dept.isActive ? 'text-emerald-700' : 'text-slate-500')}>
                        {dept.isActive ? 'Taking reports' : 'Closed'}
                      </span>
                      {controls(dept)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <TableCard>
              <table className="w-full min-w-[44rem] text-left text-xs">
                <caption className="sr-only">Departments</caption>
                <thead className={TABLE_HEAD}>
                  <tr>
                    <TH>Department</TH>
                    <TH>Description</TH>
                    <TH>Deadline</TH>
                    <TH>Workers</TH>
                    <TH className="text-right">Actions</TH>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {departments.map((dept) => (
                    <tr key={dept.id} className="transition-colors hover:bg-slate-50">
                      <th scope="row" className="px-4 py-3 font-semibold text-slate-900">
                        <span className="flex items-center gap-3">
                          <DepartmentImage dept={dept} className="h-9 w-12 shrink-0 rounded-lg border border-slate-200 object-cover" />
                          {dept.name}
                        </span>
                      </th>
                      <td className="w-full max-w-0 truncate px-4 py-3 text-slate-600">{dept.description}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{formatHours(dept.defaultSlaHours)}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{dept.workerCount ?? 0}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="flex items-center justify-end gap-3">{controls(dept)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          )}
        </SkeletonHandoff>
      )}

      <DepartmentDialog target={editing} onClose={() => setEditing(null)} />
      <ConfirmationDialog
        isOpen={Boolean(closing)}
        onClose={() => setClosing(null)}
        onConfirm={() => {
          if (closing) setActive.mutate(closing);
        }}
        title={`Close ${closing?.name ?? 'department'}?`}
        description="It will stop getting new reports. Reports it already has stay where they are, and you can open it again."
        confirmText="Hold to close"
        variant="danger"
        isLoading={setActive.isPending}
      />
    </div>
  );
};

/** The form for a new department and for changing one. */
const DepartmentDialog: React.FC<{ target: Department | 'new' | null; onClose: () => void }> = ({ target, onClose }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const existing = target !== 'new' ? target : null;
  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<DepartmentFormData>({ resolver: zodResolver(departmentSchema) });

  useEffect(() => {
    if (!target) return;
    reset(
      existing
        ? { name: existing.name, description: existing.description ?? '', defaultSlaHours: existing.defaultSlaHours }
        : { name: '', description: '', defaultSlaHours: 48 }
    );
  }, [target, existing, reset]);

  const onSubmit = async (data: DepartmentFormData) => {
    try {
      const saved = existing
        ? await departmentService.updateDepartment(existing.id, data)
        : await departmentService.createDepartment(data);
      toast.success(existing ? `${saved.name} has been updated.` : `${saved.name} is ready to take reports.`);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      onClose();
    } catch (err) {
      setError('name', { message: parseApiError(err).message });
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      title={existing ? 'Edit Department' : 'Add Department'}
      description={existing ? existing.name : 'Reports in its categories will be sent here.'}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Department Name" required error={errors.name?.message} {...register('name')} />
        <Textarea label="What it looks after" required rows={3} error={errors.description?.message} {...register('description')} />
        <Input
          label="Hours to resolve a report"
          required
          type="number"
          min={1}
          max={720}
          inputMode="numeric"
          helperText="New reports for this department get a deadline this many hours away."
          error={errors.defaultSlaHours?.message}
          {...register('defaultSlaHours', { valueAsNumber: true })}
        />
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isSubmitting}>{existing ? 'Save Changes' : 'Create Department'}</Button>
        </div>
      </form>
    </Modal>
  );
};
