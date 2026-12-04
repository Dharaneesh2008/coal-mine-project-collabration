import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('minetwin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config.url?.includes('/auth/login')) {
      localStorage.removeItem('minetwin_token');
      localStorage.removeItem('minetwin_user');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/sensor-simulator') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
