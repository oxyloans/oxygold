export const API_BASE_URL: string;
export const getCashfreeMode: (isTestUser?: boolean) => 'sandbox' | 'production';
export type CampaignVisibility = 'test' | 'live' | 'both';
export const CAMPAIGN_VISIBILITY: string;
export const canViewCampaigns: (isTestUser?: boolean) => boolean;
export const SHOW_TEST_CAMPAIGNS_TO_ALL: boolean;
export const shouldIncludeTestCampaigns: (isTestUser?: boolean) => boolean;
export const SHOW_NEW_YEAR_WISHES: boolean;
