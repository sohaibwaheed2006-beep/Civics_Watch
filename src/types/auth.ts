/** The person who is signed in, and what signing in and registering need. */
export type Role = 'citizen' | 'admin' | 'worker';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  phone?: string;
  departmentId?: string;
  departmentName?: string;
  /** Set for hospital staff, who answer calls for help instead of reports. */
  hospitalId?: number | null;
  hospitalName?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  user: User;
}
