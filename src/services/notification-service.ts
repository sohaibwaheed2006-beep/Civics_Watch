import { apiClient, toList } from '@/lib/api-client';
import { Notification } from '@/types/notification';

// Backend NotificationRead exposes `notificationType` (after camelCasing),
// while the UI reads `type`. Reconcile the field names and coerce ids to the
// strings the components expect.
function normalizeNotification(raw: any): Notification {
  if (!raw || typeof raw !== 'object') return raw;
  return {
    ...raw,
    id: String(raw.id),
    userId: raw.userId != null ? String(raw.userId) : raw.userId,
    reportId: raw.reportId != null ? String(raw.reportId) : undefined,
    type: raw.type ?? raw.notificationType,
  } as Notification;
}

export const notificationService = {
  /** The newest 100 of whoever is signed in: the server knows who from the token. */
  async getNotifications(): Promise<Notification[]> {
    const response = await apiClient.get('/notifications', { params: { page_size: 100 } });
    return toList<Notification>(response.data).map(normalizeNotification);
  },

  async markAsRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${id}/read`);
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.post('/notifications/mark-all-read');
  },
};
