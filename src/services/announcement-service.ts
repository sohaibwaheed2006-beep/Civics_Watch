/** Announcements by the admin: send, list, take back. */
import { apiClient } from '@/lib/api-client';
import { AnnouncementFormData } from '@/schemas/announcement-schema';
import { Announcement, AnnouncementSetup } from '@/types/announcement';
import { PaginatedResponse } from '@/types/api';

const BASE = '/announcements';

const post = async (path: string, body?: unknown): Promise<Announcement> =>
  (await apiClient.post<Announcement>(`${BASE}${path}`, body)).data;

export const announcementService = {
  getSetup: async (): Promise<AnnouncementSetup> => (await apiClient.get<AnnouncementSetup>(`${BASE}/setup`)).data,
  list: async (page = 1, limit = 10): Promise<PaginatedResponse<Announcement>> =>
    (await apiClient.get<PaginatedResponse<Announcement>>(BASE, { params: { page, pageSize: limit } })).data,
  send: (body: AnnouncementFormData) => post('', body),
  withdraw: (id: number) => post(`/${id}/withdraw`),
  resumeEmails: (id: number) => post(`/${id}/resume-emails`),
};
