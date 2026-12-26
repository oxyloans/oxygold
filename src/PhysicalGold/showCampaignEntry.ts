import { Modal } from "antd";
import { claimEntryNotice } from "./campaignEntryNotice";
import { fetchMyParticipation, type CampaignEligibility } from "./physicalGoldService";

export function showCampaignEntry(orderId: string | number, entry: CampaignEligibility | null) {
  if (!entry || !claimEntryNotice(orderId, entry)) return false;
  const { campaignId, drawId } = entry;
  const message = `You have qualified for ${entry.campaignName}. Draw ID: ${drawId}.`;
  const popup = Modal.success({
    title: "Lucky draw entry confirmed",
    content: message,
    okText: "Got it",
    centered: true,
  });
  if (campaignId && drawId) {
    void fetchMyParticipation(campaignId, drawId).then(part => {
      if (part.campaignId === campaignId && part.drawId === drawId && part.entryCode) {
        popup.update({ content: `${message} Entry code: ${part.entryCode}` });
      }
    }).catch(() => { /* Keep the confirmed draw ID if ticket lookup fails. */ });
  }
  return true;
}
