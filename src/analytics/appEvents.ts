import { trackEvent, setAnalyticsUserId, getStoredUtmParams, type EcommerceItem } from './ga4';

export type AuthRole = 'user' | 'admin' | 'partner' | 'partner_admin' | 'delivery_boy';

export const analytics = {
  clearUserId() { setAnalyticsUserId(null); },
  // Authentication Events
  trackOtpRequested(flow: 'login' | 'register' | 'forgot_password', role: AuthRole = 'user') {
    trackEvent('otp_requested', { auth_flow: flow, user_role: role });
  },

  trackLoginSuccess(method: 'otp' | 'password' | 'hidden_login', role: AuthRole = 'user', userId?: string | number | null) {
    if (userId) setAnalyticsUserId(userId);
    trackEvent('login', { method, user_role: role, ...getStoredUtmParams() });
  },

  trackLoginFailure(method: 'otp' | 'password' | 'hidden_login', reason: string, role: AuthRole = 'user') {
    trackEvent('auth_failure', { auth_flow: 'login', method, reason, user_role: role });
  },

  trackSignUpSuccess(method: 'otp' | 'password', role: AuthRole = 'user', userId?: string | number | null) {
    if (userId) setAnalyticsUserId(userId);
    trackEvent('sign_up', { method, user_role: role, ...getStoredUtmParams() });
  },

  trackSignUpFailure(method: 'otp' | 'password', reason: string, role: AuthRole = 'user') {
    trackEvent('auth_failure', { auth_flow: 'register', method, reason, user_role: role });
  },

  trackForgotPassword(stage: 'initiated' | 'otp_sent' | 'success' | 'failure', reason?: string) {
    trackEvent('forgot_password', { stage, reason });
  },

  trackLogout(role: AuthRole = 'user') {
    trackEvent('logout', { user_role: role });
    setAnalyticsUserId(null);
  },

  // E-Commerce & Physical Gold Events (GA4 Recommended)
  trackViewItemList(listName: string, items: EcommerceItem[]) {
    trackEvent('view_item_list', {
      item_list_name: listName,
      items: items.slice(0, 200),
    });
  },

  trackViewItem(item: EcommerceItem, value?: number) {
    trackEvent('view_item', {
      currency: item.currency || 'INR',
      value: value ?? item.price ?? 0,
      items: [item],
    });
  },

  trackSelectItem(listName: string, item: EcommerceItem) {
    trackEvent('select_item', {
      item_list_name: listName,
      items: [item],
    });
  },

  trackAddToCart(item: EcommerceItem, value?: number) {
    trackEvent('add_to_cart', {
      currency: item.currency || 'INR',
      value: value ?? (item.price || 0) * (item.quantity || 1),
      items: [item],
    });
  },

  trackRemoveFromCart(item: EcommerceItem, value?: number) {
    trackEvent('remove_from_cart', {
      currency: item.currency || 'INR',
      value: value ?? (item.price || 0) * (item.quantity || 1),
      items: [item],
    });
  },

  trackViewCart(value: number, items: EcommerceItem[]) {
    trackEvent('view_cart', {
      currency: 'INR',
      value,
      items: items.slice(0, 200),
    });
  },

  trackAddToWishlist(item: EcommerceItem) {
    trackEvent('add_to_wishlist', {
      currency: 'INR',
      value: item.price ?? 0,
      items: [item],
    });
  },

  trackRemoveFromWishlist(item: EcommerceItem) {
    trackEvent('remove_from_wishlist', {
      currency: 'INR',
      value: item.price ?? 0,
      items: [item],
    });
  },

  trackBeginCheckout(value: number, items: EcommerceItem[], coupon?: string, flowType: 'physical_gold' | 'digital_gold' = 'physical_gold') {
    trackEvent('begin_checkout', {
      currency: 'INR',
      value,
      coupon,
      flow_type: flowType,
      items: items.slice(0, 200),
    });
  },

  trackAddPaymentInfo(value: number, paymentType: string, items: EcommerceItem[], flowType: 'physical_gold' | 'digital_gold' = 'physical_gold') {
    trackEvent('add_payment_info', {
      currency: 'INR',
      value,
      payment_type: paymentType,
      flow_type: flowType,
      items: items.slice(0, 200),
    });
  },

  trackPurchase(params: {
    transactionId: string;
    value: number;
    tax?: number;
    shipping?: number;
    coupon?: string;
    items: EcommerceItem[];
    flowType?: 'physical_gold' | 'digital_gold';
  }) {
    trackEvent('purchase', {
      transaction_id: params.transactionId,
      currency: 'INR',
      value: params.value,
      tax: params.tax,
      shipping: params.shipping,
      coupon: params.coupon,
      flow_type: params.flowType || 'physical_gold',
      items: params.items.slice(0, 200),
      ...getStoredUtmParams(),
    });
  },

  trackPaymentFailure(transactionId: string, value: number, reason: string, flowType: 'physical_gold' | 'digital_gold' = 'physical_gold') {
    trackEvent('payment_failure', {
      transaction_id: transactionId,
      currency: 'INR',
      value,
      reason,
      flow_type: flowType,
    });
  },

  // Digital Gold / Silver Business Events
  trackDigitalGoldAction(
    action: 'buy_initiated' | 'sell_initiated' | 'sell_success' | 'sell_failure',
    params: { metal?: 'gold' | 'silver'; grams?: number; amount?: number; transactionId?: string; reason?: string }
  ) {
    trackEvent(`digital_gold_${action}`, {
      currency: 'INR',
      metal: params.metal || 'gold',
      grams: params.grams,
      value: params.amount,
      transaction_id: params.transactionId,
      reason: params.reason,
    });
  },

  // Search, Promotions & Campaigns
  trackSearch(searchTerm: string, category?: string, resultCount?: number) {
    trackEvent('search', {
      search_term: searchTerm,
      search_category: category,
      result_count: resultCount,
    });
  },

  trackBannerClick(promotionId: string, promotionName: string, location?: string) {
    trackEvent('select_promotion', {
      promotion_id: promotionId,
      promotion_name: promotionName,
      creative_slot: location,
    });
  },

  trackCampaignAction(campaignName: string, action: string, extra?: Record<string, unknown>) {
    trackEvent('campaign_interaction', {
      campaign_name: campaignName,
      action,
      ...extra,
    });
  },

  // UI Interactions
  trackButtonClick(label: string, section?: string, extra?: Record<string, unknown>) {
    trackEvent('button_click', { button_label: label, section, ...extra });
  },

  trackLinkClick(label: string, url: string, isExternal: boolean) {
    trackEvent('link_click', {
      link_text: label,
      link_url: url,
      outbound: isExternal,
    });
  },

  trackMenuClick(itemLabel: string, destination?: string) {
    trackEvent('menu_click', { menu_item: itemLabel, destination });
  },

  trackModal(action: 'open' | 'close', modalName: string) {
    trackEvent(action === 'open' ? 'modal_open' : 'modal_close', { modal_name: modalName });
  },

  trackDropdownSelect(dropdownName: string, selectedValue: string) {
    trackEvent('dropdown_select', { dropdown_name: dropdownName, selected_value: selectedValue });
  },

  trackTabSelect(tabGroup: string, tabName: string) {
    trackEvent('tab_select', { tab_group: tabGroup, tab_name: tabName });
  },

  // Forms
  trackFormSubmit(formName: string, status: 'success' | 'failure', extra?: Record<string, unknown>) {
    trackEvent('form_submit', { form_name: formName, status, ...extra });
  },

  trackFormValidationError(formName: string, fieldName: string, message?: string) {
    trackEvent('form_validation_error', {
      form_name: formName,
      field_name: fieldName,
      error_message: message,
    });
  },

  // Files
  trackFileDownload(fileName: string, fileExtension?: string, source?: string) {
    trackEvent('file_download', {
      file_name: fileName,
      file_extension: fileExtension,
      source,
    });
  },

  trackFileUpload(fileName: string, fileType?: string, context?: string) {
    trackEvent('file_upload', {
      file_name: fileName,
      file_type: fileType,
      context,
    });
  },

  // AI & Custom Features
  trackAiFeatureUsage(feature: 'oxygold_ai_chat' | 'image_creation' | 'video_creation' | 'voice_assistant', action: string, extra?: Record<string, unknown>) {
    trackEvent('ai_feature_usage', { feature, action, ...extra });
  },

  // Errors
  trackError(description: string, fatal = false, source?: string) {
    trackEvent('exception', {
      description,
      fatal,
      error_source: source,
    });
  },
};
