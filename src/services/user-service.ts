/** Accounts, for the admin. */
import { apiClient } from '@/lib/api-client';
import {
  UserListItem,
  UserFilterParams,
  CreateWorkerPayload,
  UpdateUserPayload,
} from '@/types/user';
import { User } from '@/types/auth';
import { PaginatedResponse } from '@/types/api';

export const userService = {
  async getUsers(params: UserFilterParams = {}): Promise<PaginatedResponse<UserListItem>> {
    // The server refuses (422) an empty search, a role of 'all' and names it
    // does not know, so only the filters that are set are sent, by its names.
    const query: Record<string, unknown> = {
      page: params.page ?? 1,
      page_size: params.limit ?? 10,
    };
    if (params.search && params.search.trim()) query.search = params.search.trim();
    if (params.role && params.role !== 'all') query.role = params.role;
    if (params.departmentId && params.departmentId !== 'all') {
      query.department_id = params.departmentId;
    }
    if (params.isActive !== undefined) query.is_active = params.isActive;

    const response = await apiClient.get<PaginatedResponse<UserListItem>>('/users', {
      params: query,
    });
    return response.data;
  },

  async createWorker(payload: CreateWorkerPayload): Promise<User> {
    const response = await apiClient.post<User>('/users/workers', payload);
    return response.data;
  },

  async updateUser(id: string, payload: UpdateUserPayload): Promise<User> {
    const response = await apiClient.patch<User>(`/users/${id}`, payload);
    return response.data;
  },
};
