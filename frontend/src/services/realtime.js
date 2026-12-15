import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_URL.replace(/\/api\/?$/, '');

export const connectRealtime = () => {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null;
  if (!token) return null;
  return io(SOCKET_URL, { auth: { token }, withCredentials: true });
};
