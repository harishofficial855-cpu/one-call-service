export const getApiErrorMessage = (error, fallback) => {
  const serverMessage = error?.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (error?.request) {
    return 'The API could not be reached. Check your connection and the backend CORS configuration.';
  }
  return fallback;
};
