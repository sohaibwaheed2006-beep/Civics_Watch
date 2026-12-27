/** The same list as NotificationType on the server (app/core/enums.py). */
export type NotificationType =
  | 'report_submitted'
  | 'status_changed'
  | 'assignment'
  | 'reassignment'
  | 'resolved'
  | 'rejected'
  | 'reopened'
  | 'deadline_warning'
  | 'overdue'
  | 'emergency_alert'
  | 'sos'
  | 'announcement';

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  reportId?: string;
  isRead: boolean;
  createdAt: string;
}
