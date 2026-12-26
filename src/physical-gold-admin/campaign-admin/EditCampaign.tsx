import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getCampaignDetails } from './campaignApi';
import { CampaignForm } from './CampaignForm';
import type { CampaignDetails } from './operations';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';

export function EditCampaign({
  campaignId,
  onUpdated,
  onBack,
}: {
  campaignId: number;
  onUpdated: (details: CampaignDetails) => void;
  onBack?: () => void;
}) {
  const [details, setDetails] = useState<CampaignDetails>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getCampaignDetails(campaignId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetails(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : 'Unable to load campaign details.',
          );
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [campaignId]);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2.5 py-8 text-sm text-[#635a73]">
          <Loader2 size={16} className="animate-spin text-[#6339b4]" />
          <span>Loading campaign #{campaignId}…</span>
        </CardContent>
      </Card>
    );
  }

  if (error || !details) {
    return (
      <Card>
        <CardContent className="space-y-3 py-6">
          <p className="text-sm font-medium text-[#b42318]" role="alert">
            {error || 'Campaign not found.'}
          </p>
          {onBack && (
            <Button variant="outline" size="sm" onClick={onBack}>
              Back to campaigns
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <CampaignForm
      initialDetails={details}
      onSaved={onUpdated}
      onCancel={onBack}
    />
  );
}
