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

// Controls who can see customer campaign flows: 'test' | 'live' | 'both'
export const CAMPAIGN_VISIBILITY =
  (import.meta.env.VITE_CAMPAIGN_VISIBILITY || 'test').trim().toLowerCase();

export const canViewCampaigns = (isTestUser = false) => {
  if (CAMPAIGN_VISIBILITY === 'both') return true;
  if (CAMPAIGN_VISIBILITY === 'live') return !isTestUser;
  return Boolean(isTestUser);
};
