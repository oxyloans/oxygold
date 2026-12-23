import { Modal } from "antd";
import { claimEntryNotice } from "./campaignEntryNotice";
import type { CampaignEligibility } from "./physicalGoldService";

export function showCampaignEntry(orderId: string | number, entry: CampaignEligibility | null) {
  if (!entry || !claimEntryNotice(orderId, entry)) return false;
  Modal.success({
    title: "Lucky draw entry confirmed",
    content: `You have qualified for ${entry.campaignName}. Your entry is confirmed for this draw.`,
    okText: "Got it",
    centered: true,
  });
  return true;
}
