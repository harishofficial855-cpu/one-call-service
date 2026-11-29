const TOKEN_KEY = 'hospitalToken';
const USER_KEY = 'hospitalUser';

export const getHospitalToken = () => {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
};

export const getHospitalUser = () => {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(window.localStorage.getItem(USER_KEY) || 'null');
  } catch {
    window.localStorage.removeItem(USER_KEY);
    return null;
  }
};

export const saveHospitalSession = (hospital, token) => {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(hospital));
};

export const clearHospitalSession = () => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
};
