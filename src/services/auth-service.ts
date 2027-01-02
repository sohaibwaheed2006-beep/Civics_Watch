import { apiClient, authStorage } from '@/lib/api-client';
import { leaveDevice } from '@/lib/device-alerts';
import { AuthResponse, LoginCredentials, RegisterData, User } from '@/types/auth';
import { AxiosError } from 'axios';

// Whether somebody may come in is always decided by the server. When it cannot
// be reached, signing in fails with an error; nobody is ever let in without it.
export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/login', credentials);
    authStorage.setToken(data.accessToken);
    authStorage.setUser(data.user);
    return data;
  },

  async register(data: RegisterData): Promise<User> {
    // This only makes the account. The register page signs the person in right
    // after it, as a second step.
    const response = await apiClient.post<User>('/auth/register', {
      fullName: data.fullName,
      email: data.email,
      password: data.password,
      phone: data.phone,
      captchaToken: data.captchaToken,
    });
    return response.data;
  },

  /**
   * Ask the server who the stored token belongs to. Throws on ANY failure
   * (clearing the session on 401), so a resolved value means the session is
   * confirmed by the backend, not just remembered by this browser.
   */
  async fetchCurrentUser(): Promise<User> {
    try {
      const response = await apiClient.get<User>('/auth/me');
      authStorage.setUser(response.data);
      return response.data;
    } catch (error) {
      if ((error as AxiosError)?.response?.status === 401) authStorage.clear();
      throw error;
    }
  },

  async logout(): Promise<void> {
    // Whatever the server says, this browser forgets the account.
    await Promise.allSettled([leaveDevice(), apiClient.post('/auth/logout')]);
    authStorage.clear();
  },

  /** Your own details. `/users/{id}` is for administrators only. */
  async updateProfile(data: { fullName: string; phone?: string }): Promise<User> {
    const response = await apiClient.patch<User>('/auth/me', {
      fullName: data.fullName,
      phone: data.phone?.trim() || null,
    });
    return response.data;
  },

  async changePassword(data: { currentPassword: string; newPassword: string }): Promise<void> {
    await apiClient.post('/auth/change-password', data);
  },

  /**
   * Emails a code for a new password. The server answers the same way whether or
   * not the address has an account, so that nobody can find out who has one.
   */
  async forgotPassword(email: string, captchaToken?: string): Promise<string> {
    const response = await apiClient.post<{ message: string }>('/auth/forgot-password', {
      email,
      captchaToken,
    });
    return response.data.message;
  },

  /** Sets the new password. `token` is the code from that email. */
  async resetPassword(token: string, newPassword: string): Promise<string> {
    const response = await apiClient.post<{ message: string }>('/auth/reset-password', {
      token,
      newPassword,
    });
    return response.data.message;
  },
};
