import axios from 'axios';
import { API_URL } from './apiConfig.js';

const hospitalServiceProviderApi = axios.create({
  baseURL: `${API_URL}/hospital-service-providers`,
});

export default hospitalServiceProviderApi;
