import { CampaignForm } from './CampaignForm';
import type { CampaignDetails } from './operations';

export function CreateCampaign({
  onCreated,
}: {
  onCreated: (details: CampaignDetails) => void;
}) {
  return <CampaignForm onSaved={onCreated} />;
}
