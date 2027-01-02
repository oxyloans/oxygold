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

// Campaigns are visible to all users; campaignMode ('test' | 'live') controls which campaigns each user sees.
export const CAMPAIGN_VISIBILITY = 'both';

export const canViewCampaigns = (_isTestUser = false) => true;

// Set to true to show TEST campaigns to all users (guests + normal users) for now;
// change to false to stop showing TEST campaigns to non-test users (LIVE only).
export const SHOW_TEST_CAMPAIGNS_TO_ALL = false;

export const shouldIncludeTestCampaigns = (isTestUser = false) =>
  Boolean(isTestUser) || SHOW_TEST_CAMPAIGNS_TO_ALL;

// Set to true to show New Year wishes on the landing page with the running campaign;
// change to false to hide it.
export const SHOW_NEW_YEAR_WISHES = false;
