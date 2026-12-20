import api from './api';
import { API_URL } from './apiConfig';

export const categorySlug = (value) => String(value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

export const categoryImageUrl = (url) => {
  if (!url?.startsWith('/')) return url || '';
  return `${API_URL.replace(/\/api\/?$/, '')}${url}`;
};

export const fetchPublishedCategoryPages = async () => {
  const { data } = await api.get('/category-landings');
  return data.categories || [];
};

export const fetchCategoryLanding = async (slug, gender) => {
  const { data } = await api.get(`/category-landings/${encodeURIComponent(slug)}`, {
    params: gender ? { gender } : {},
  });
  return data;
};

export const fetchShowcaseService = async (serviceId) => {
  const { data } = await api.get(`/category-landings/service/${encodeURIComponent(serviceId)}`);
  return data;
};
