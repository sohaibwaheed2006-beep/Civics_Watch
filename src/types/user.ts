import { Role } from './auth';

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  avatarUrl?: string;
  phone?: string;
  departmentId?: string;
  departmentName?: string;
  hospitalId?: number | null;
  hospitalName?: string | null;
  isActive: boolean;
  createdAt: string;
  assignedTasksCount?: number;
}

export interface CreateWorkerPayload {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  /** One of the two: where the person works. */
  departmentId?: string;
  hospitalId?: number;
}

export interface UpdateUserPayload {
  fullName?: string;
  phone?: string;
  role?: Role;
  departmentId?: string;
  hospitalId?: number;
  isActive?: boolean;
}

export interface UserFilterParams {
  search?: string;
  role?: Role | 'all';
  isActive?: boolean;
  departmentId?: string | 'all';
  page?: number;
  limit?: number;
}
