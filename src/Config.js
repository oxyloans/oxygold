const PROD_API_BASE_URL = 'https://meta.oxyglobal.tech/api';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || PROD_API_BASE_URL;
