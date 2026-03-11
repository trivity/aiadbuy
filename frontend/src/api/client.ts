import axios, { AxiosError } from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || '';

const apiClient = axios.create({
  baseURL: `${API_BASE}/api`,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle token refresh on 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as any;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE}/api/auth/refresh-token`, { refreshToken });
          const { accessToken, refreshToken: newRefreshToken } = res.data;
          localStorage.setItem('accessToken', accessToken);
          localStorage.setItem('refreshToken', newRefreshToken);
          original.headers.Authorization = `Bearer ${accessToken}`;
          return apiClient(original);
        } catch {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  register: (data: { email: string; password: string; company_name?: string }) =>
    apiClient.post('/auth/register', data),
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),
  logout: () => apiClient.post('/auth/logout'),
  me: () => apiClient.get('/auth/me'),
};

export const dashboardApi = {
  get: () => apiClient.get('/dashboard'),
};

export const campaignsApi = {
  list: () => apiClient.get('/campaigns'),
  get: (id: string) => apiClient.get(`/campaigns/${id}`),
  create: (data: any) => apiClient.post('/campaigns', data),
  update: (id: string, data: any) => apiClient.put(`/campaigns/${id}`, data),
  delete: (id: string) => apiClient.delete(`/campaigns/${id}`),
};

export const apiKeysApi = {
  get: () => apiClient.get('/api-keys'),
  save: (data: any) => apiClient.post('/api-keys', data),
  delete: (type: string) => apiClient.delete(`/api-keys/${type}`),
};

export const adsApi = {
  generate: (campaign_id: string) => apiClient.post('/ads/generate', { campaign_id }),
  getPendingApproval: () => apiClient.get('/ads/pending-approval'),
  getDeployed: () => apiClient.get('/ads/deployed'),
  approve: (id: string) => apiClient.post(`/ads/${id}/approve`),
  reject: (id: string, reason?: string) => apiClient.post(`/ads/${id}/reject`, { reason }),
  pause: (id: string) => apiClient.put(`/ads/${id}/pause`),
};

export const adminApi = {
  getPackages: () => apiClient.get('/admin/packages'),
  createPackage: (data: any) => apiClient.post('/admin/packages', data),
  updatePackage: (id: string, data: any) => apiClient.put(`/admin/packages/${id}`, data),
  deletePackage: (id: string) => apiClient.delete(`/admin/packages/${id}`),
  getUsers: (params?: any) => apiClient.get('/admin/users', { params }),
  getRevenue: () => apiClient.get('/admin/revenue'),
};

export const stripeApi = {
  createCheckout: (package_slug: string, billing_interval: string) =>
    apiClient.post('/stripe/create-checkout-session', { package_slug, billing_interval }),
  getPortal: () => apiClient.get('/stripe/portal'),
};

export default apiClient;
