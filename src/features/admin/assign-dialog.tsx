/**
 * The window in which the admin gives a report to a worker, with priority,
 * deadline and a note.
 */
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { departmentService } from '@/services/department-service';
import { userService } from '@/services/user-service';
import { PRIORITY_DETAILS, PRIORITY_ORDER } from '@/lib/constants';
import { plural } from '@/lib/formatters';
import { AssignReportPayload, Report, ReportPriority } from '@/types/report';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

/** The picker gives local time with no zone; the API reads that as UTC. */
const toIso = (local: string) => (local ? new Date(local).toISOString() : undefined);

export const AssignDialog: React.FC<{
  report: Report;
  isOpen: boolean;
  isSaving: boolean;
  /** Filled in when the form opens; the admin can change both. */
  suggestion?: { departmentId?: string; workerId?: string };
  onClose: () => void;
  onAssign: (payload: AssignReportPayload) => void;
}> = ({ report, isOpen, isSaving, suggestion, onClose, onAssign }) => {
  const [departmentId, setDepartmentId] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [priority, setPriority] = useState<ReportPriority>(report.priority);
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDepartmentId(String(report.departmentId ?? suggestion?.departmentId ?? ''));
    setWorkerId(String(report.assignedWorkerId ?? suggestion?.workerId ?? ''));
    setPriority(report.priority);
    setDeadline('');
    setNote('');
    // Only when the form opens: a late suggestion must not undo a choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getDepartments(),
    enabled: isOpen,
  });
  const workers = useQuery({
    queryKey: ['workers', departmentId],
    queryFn: () => userService.getUsers({ role: 'worker', departmentId: departmentId || undefined, isActive: true, limit: 100 }),
    enabled: isOpen,
  });
  // Hospital staff are workers too, but they do not repair anything.
  const people = (workers.data?.data ?? []).filter((w) => !w.hospitalId);
  const chosen = people.some((w) => String(w.id) === workerId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={report.assignedWorkerId ? 'Reassign Field Worker' : 'Assign Field Worker'}
      description="The worker and the person who reported it will both be told."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (chosen) onAssign({ workerId, priority, deadline: toIso(deadline), note: note.trim() || undefined });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Department"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setWorkerId('');
            }}
          >
            <option value="">Any department</option>
            {departments.filter((d) => d.isActive || String(d.id) === departmentId).map((d) => (
              <option key={d.id} value={String(d.id)}>{d.name}</option>
            ))}
          </Select>
          <Select
            label="Worker"
            value={chosen ? workerId : ''}
            onChange={(e) => setWorkerId(e.target.value)}
            disabled={workers.isLoading}
            helperText={workers.isSuccess && people.length === 0 ? 'This department has no active workers.' : undefined}
          >
            <option value="">{workers.isLoading ? 'Loading…' : 'Choose a worker'}</option>
            {people.map((w) => (
              <option key={w.id} value={String(w.id)}>{w.fullName}</option>
            ))}
          </Select>
          <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as ReportPriority)}>
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>{PRIORITY_DETAILS[p].label}</option>
            ))}
          </Select>
          <Input
            label="Deadline"
            optional
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            helperText={
              report.deadline
                ? 'Leave blank to keep the current one'
                : `Leave blank for the usual ${plural(departments.find((d) => String(d.id) === departmentId)?.defaultSlaHours ?? 48, 'hour')}`
            }
          />
        </div>
        <Textarea label="Note for the worker" optional rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!chosen} isLoading={isSaving}>Confirm Assignment</Button>
        </div>
      </form>
    </Modal>
  );
};
