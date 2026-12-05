import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const safeStorage = {
  getItem(key) {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  },
  removeItem(key) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  },
};

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = safeStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && safeStorage.getItem('token')) {
      let role = 'customer';
      try {
        role = JSON.parse(safeStorage.getItem('user') || 'null')?.role || role;
      } catch {
        role = 'customer';
      }
      safeStorage.removeItem('token');
      safeStorage.removeItem('user');
      if (typeof window !== 'undefined') {
        const loginPath = role === 'admin'
          ? '/admin'
          : role === 'provider'
            ? '/provider/login'
            : role === 'doctor'
              ? '/doctor/login'
              : '/customer/login';
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
