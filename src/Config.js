// const PROD_API_BASE_URL = 'https://meta.oxyglobal.tech/api';
// const DEV_API_BASE_URL = 'https://api.182.18.139.198.nip.io/api';

// export const API_BASE_URL =
//   import.meta.env.VITE_API_BASE_URL || PROD_API_BASE_URL || DEV_API_BASE_URL;

// export const getCashfreeMode = (isTestUser = false) => {
//   const envMode = (import.meta.env.VITE_CASHFREE_MODE || '').trim().toLowerCase();
//   if (envMode === 'sandbox' || envMode === 'production') {
//     return envMode;
//   }
//   return isTestUser ? 'sandbox' : 'production';
// };


// Change this to true for TEST and false for LIVE
const IS_TEST_MODE = true;

const PROD_API_BASE_URL = 'https://meta.oxyglobal.tech/api';
const DEV_API_BASE_URL = 'https://api.182.18.139.198.nip.io/api';

// API Configuration
export const API_BASE_URL = IS_TEST_MODE
  ? DEV_API_BASE_URL
  : PROD_API_BASE_URL;

// Cashfree Configuration
export const getCashfreeMode = () => {
  return IS_TEST_MODE ? 'sandbox' : 'production';
};
