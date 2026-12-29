import axios, { AxiosProgressEvent } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const authApi = {
  register: (data: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => api.post('/auth/register', data),
  login: (data: { email: string; password: string }) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  updateProfile: (data: { fullName?: string; currentPassword?: string; newPassword?: string }) =>
    api.patch('/auth/profile', data),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data: { token: string; password: string; confirmPassword: string }) =>
    api.post('/auth/reset-password', data),
  searchUsers: (q: string) => api.get('/auth/users/search', { params: { q } }),
};

export const filesApi = {
  upload: (
    files: File[],
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    return api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      signal,
      onUploadProgress: (e: AxiosProgressEvent) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
  },
  list: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
    sortBy?: string;
    sortOrder?: string;
    starred?: boolean;
    trash?: boolean;
    recent?: boolean;
  }) => api.get('/files', { params }),
  getById: (id: string) => api.get(`/files/${id}`),
  downloadBlob: (
    id: string,
    preview = false,
    onProgress?: (percent: number) => void
  ) =>
    api.get(`/files/${id}/download`, {
      params: preview ? { preview: '1' } : undefined,
      responseType: 'blob',
      onDownloadProgress: (e: AxiosProgressEvent) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    }),
  rename: (id: string, name: string) => api.patch(`/files/${id}/rename`, { name }),
  toggleStar: (id: string) => api.patch(`/files/${id}/star`),
  softDelete: (id: string) => api.delete(`/files/${id}`),
  restore: (id: string) => api.post(`/files/${id}/restore`),
  permanentDelete: (id: string) => api.delete(`/files/${id}/permanent`),
};

export const sharesApi = {
  shareWithUser: (data: {
    fileId: string;
    recipientEmail: string;
    permission: 'viewer' | 'editor';
    expiresAt?: string | null;
  }) => api.post('/shares/user', data),
  createLink: (data: {
    fileId: string;
    accessType: 'anyone' | 'specific_emails';
    allowedEmails?: string[];
    password?: string | null;
    permission?: 'viewer' | 'editor';
    expiresAt?: string | null;
    maxDownloads?: number | null;
  }) => api.post('/shares/link', data),
  getSent: () => api.get('/shares/sent'),
  getReceived: () => api.get('/shares/received'),
  getById: (id: string) => api.get(`/shares/${id}`),
  updatePermissions: (
    id: string,
    data: { permission?: 'viewer' | 'editor'; expiresAt?: string | null; maxDownloads?: number | null }
  ) => api.patch(`/shares/${id}/permissions`, data),
  revoke: (id: string) => api.delete(`/shares/${id}/revoke`),
};

export const publicSharesApi = {
  getInfo: (token: string) => api.get(`/public/share/${token}`),
  verify: (token: string, data: { password?: string; email?: string }) =>
    api.post(`/public/share/${token}/verify`, data),
  downloadBlob: (token: string, grantToken?: string) =>
    api.get(`/public/share/${token}/download`, {
      headers: grantToken ? { 'X-Share-Grant': grantToken } : undefined,
      responseType: 'blob',
    }),
};

export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats'),
  getRecent: () => api.get('/dashboard/recent'),
};

export const securityApi = {
  getOverview: () => api.get('/security/overview'),
  getActivity: (params?: { page?: number; limit?: number; action?: string; status?: string }) =>
    api.get('/security/activity', { params }),
};
