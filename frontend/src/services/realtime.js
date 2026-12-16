import { io } from 'socket.io-client';
import { SOCKET_URL } from './apiConfig.js';

export const connectRealtime = () => {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null;
  if (!token) return null;
  return io(SOCKET_URL, { auth: { token }, withCredentials: true });
};
