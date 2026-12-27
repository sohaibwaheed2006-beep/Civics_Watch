/** The departments of the city. */
import { apiClient, toList } from '@/lib/api-client';
import {
  Department,
  CreateDepartmentPayload,
  UpdateDepartmentPayload,
} from '@/types/department';

export const departmentService = {
  async getDepartments(): Promise<Department[]> {
    const response = await apiClient.get('/departments', {
      params: { page: 1, page_size: 100 },
    });
    return toList<Department>(response.data);
  },

  async createDepartment(payload: CreateDepartmentPayload): Promise<Department> {
    const response = await apiClient.post<Department>('/departments', payload);
    return response.data;
  },

  async updateDepartment(id: string, payload: UpdateDepartmentPayload): Promise<Department> {
    const response = await apiClient.patch<Department>(`/departments/${id}`, payload);
    return response.data;
  },
};
