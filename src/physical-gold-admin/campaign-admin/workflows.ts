export type AdminSectionSlug =
  | 'dashboard'
  | 'campaigns'
  | 'create'
  | 'gifts'
  | 'lucky-draws'
  | 'participants'
  | 'purchases'
  | 'prize-delivery';

export interface AdminNavItem {
  slug: AdminSectionSlug;
  label: string;
  needsCampaign?: boolean;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { slug: 'dashboard', label: 'Dashboard', needsCampaign: true },
  { slug: 'campaigns', label: 'Campaigns', needsCampaign: false },
  { slug: 'create', label: 'Create Campaign', needsCampaign: false },
  { slug: 'gifts', label: 'Gifts', needsCampaign: false },
  { slug: 'lucky-draws', label: 'Lucky Draws', needsCampaign: true },
  { slug: 'participants', label: 'Participants', needsCampaign: true },
  { slug: 'purchases', label: 'Purchases', needsCampaign: true },
  { slug: 'prize-delivery', label: 'Prize Delivery', needsCampaign: true },
];

export function isAdminSectionSlug(value: string): value is AdminSectionSlug {
  return ADMIN_NAV_ITEMS.some(item => item.slug === value);
}
