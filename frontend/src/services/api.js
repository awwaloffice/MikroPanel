/**
 * Axios API Service
 * Handles all HTTP requests with auth interceptors
 */
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor - attach token
api.interceptors.request.use((config) => {
  // Token is set in auth store - already in defaults
  return config;
});

// Response interceptor - handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Try to refresh token
        const stored = JSON.parse(localStorage.getItem('auth-storage') || '{}');
        const refreshToken = stored?.state?.refreshToken;

        if (refreshToken) {
          const res = await axios.post('/api/auth/refresh', { refreshToken });
          const { accessToken } = res.data;

          // Update stored token
          const authState = JSON.parse(localStorage.getItem('auth-storage') || '{}');
          if (authState.state) {
            authState.state.accessToken = accessToken;
            localStorage.setItem('auth-storage', JSON.stringify(authState));
          }

          api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
          originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;
          return api(originalRequest);
        }
      } catch {
        // Refresh failed - redirect to login
        localStorage.removeItem('auth-storage');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default api;
