/**
 * Everything of the emergency system: alerts, hospitals and calls for help.
 * The server's side is in app/api/v1/endpoints/emergency.py.
 */
import { apiClient } from '@/lib/api-client';
import { PaginatedResponse } from '@/types/api';
import {
  AdminAlert, EmergencyAlert, EmergencyKind, EmergencyNow, EmergencyStatus, Hospital, HospitalPayload,
  NearHospital, SosCall, SosPayload,
} from '@/types/emergency';

const BASE = '/emergency';

const get = async <T>(path: string, params?: Record<string, unknown>): Promise<T> =>
  (await apiClient.get<T>(`${BASE}${path}`, { params })).data;
const post = async <T>(path: string, body?: unknown): Promise<T> =>
  (await apiClient.post<T>(`${BASE}${path}`, body)).data;
const patch = async <T>(path: string, body: unknown): Promise<T> =>
  (await apiClient.patch<T>(`${BASE}${path}`, body)).data;

// There is no example data to fall back on here: a call for help that only
// seems to have been sent would be worse than an error.
export const emergencyService = {
  now: () => get<EmergencyNow>('/now'),

  // Alerts
  getAlerts: (page = 1, limit = 10) =>
    get<PaginatedResponse<EmergencyAlert>>('/alerts', { page, pageSize: limit }),
  getAdminAlerts: (page = 1, limit = 10) =>
    get<PaginatedResponse<AdminAlert>>('/admin/alerts', { page, pageSize: limit }),
  startAlert: (body: { kind: EmergencyKind; area: string; message?: string; hours: number }) =>
    post<AdminAlert>('/alerts', body),
  editAlert: (id: number, body: { message?: string; hours?: number }) =>
    patch<AdminAlert>(`/alerts/${id}`, body),
  sendAlert: (id: number) => post<AdminAlert>(`/alerts/${id}/send`),
  endAlert: (id: number) => post<AdminAlert>(`/alerts/${id}/end`),
  resumeEmails: (id: number) => post<AdminAlert>(`/alerts/${id}/resume-emails`),
  practice: (kind: EmergencyKind) => post<AdminAlert | null>('/practice', { kind }),

  // How it is set up
  getStatus: () => get<EmergencyStatus>('/status'),
  setAutoAlerts: (autoAlerts: boolean) => patch<EmergencyStatus>('/status', { autoAlerts }),

  // Hospitals
  getNearbyHospitals: (latitude: number, longitude: number, limit = 12) =>
    get<NearHospital[]>('/hospitals/nearby', { latitude, longitude, limit }),
  getHospitals: (params: { search?: string; connected?: boolean; page?: number; limit?: number }) =>
    get<PaginatedResponse<Hospital>>('/hospitals', {
      // An empty search is refused by the server.
      search: params.search?.trim() || undefined,
      connected: params.connected,
      page: params.page ?? 1,
      pageSize: params.limit ?? 12,
    }),
  addHospital: (body: HospitalPayload) => post<Hospital>('/hospitals', body),
  editHospital: (id: number, body: HospitalPayload) => patch<Hospital>(`/hospitals/${id}`, body),

  // Calls for help
  sendSos: (body: SosPayload) => post<SosCall>('/sos', body),
  getCalls: (isOpen: boolean, page = 1, limit = 50) =>
    get<PaginatedResponse<SosCall>>('/sos', { isOpen, page, pageSize: limit }),
  acceptCall: (id: number) => post<SosCall>(`/sos/${id}/accept`),
  writeMessage: (id: number, body: string) => post<SosCall>(`/sos/${id}/messages`, { body }),
  passOnCall: async (id: number) => (await post<{ message: string }>(`/sos/${id}/pass-on`)).message,
  assignCall: (id: number, hospitalId: number) => post<SosCall>(`/sos/${id}/assign`, { hospitalId }),
  completeCall: (id: number, note?: string) => post<SosCall>(`/sos/${id}/complete`, { note }),
  cancelCall: (id: number) => post<SosCall>(`/sos/${id}/cancel`),
};
