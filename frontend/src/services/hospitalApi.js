import axios from 'axios';
import { getHospitalToken } from './hospitalSession';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const hospitalApi = axios.create({
  baseURL: `${API_URL}/hospitals`,
  headers: { 'Content-Type': 'application/json' },
});

hospitalApi.interceptors.request.use((config) => {
  const token = getHospitalToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

hospitalApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      typeof window !== 'undefined' &&
      window.location.pathname.startsWith('/hospital') &&
      !window.location.pathname.endsWith('/login') &&
      !window.location.pathname.endsWith('/register')
    ) {
      window.localStorage.removeItem('hospitalToken');
      window.localStorage.removeItem('hospitalUser');
      window.location.href = '/hospital/login';
    }
    return Promise.reject(error);
  }
);

export default hospitalApi;
