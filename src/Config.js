const PROD_API_BASE_URL = 'https://meta.oxyglobal.tech/api';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || PROD_API_BASE_URL;

export const getCashfreeMode = (isTestUser = false) => {
  const envMode = (import.meta.env.VITE_CASHFREE_MODE || '').trim().toLowerCase();
  if (envMode === 'sandbox' || envMode === 'production') {
    return envMode;
  }
  return isTestUser ? 'sandbox' : 'production';
};
