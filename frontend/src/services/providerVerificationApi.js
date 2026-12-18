import api from './api';

export const getProviderVerifications = () => api.get('/admin/provider-verifications');

export const getProviderVerification = (providerUserId) =>
  api.get(`/admin/providers/${providerUserId}/service-verification`);

export const createProviderVerification = (providerUserId, payload) =>
  api.post(`/admin/providers/${providerUserId}/service-verification`, payload);

export const approveProviderVerification = (providerUserId, verificationId, payload) =>
  api.post(
    `/admin/providers/${providerUserId}/service-verification/${verificationId}/approve`,
    payload
  );

export const rejectProviderVerification = (providerUserId, verificationId, payload) =>
  api.post(
    `/admin/providers/${providerUserId}/service-verification/${verificationId}/reject`,
    payload
  );

export const revokeProviderVerification = (providerUserId, verificationId, payload) =>
  api.post(
    `/admin/providers/${providerUserId}/service-verification/${verificationId}/revoke`,
    payload
  );
