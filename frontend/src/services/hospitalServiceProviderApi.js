import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const hospitalServiceProviderApi = axios.create({
  baseURL: `${API_URL}/hospital-service-providers`,
});

export default hospitalServiceProviderApi;
