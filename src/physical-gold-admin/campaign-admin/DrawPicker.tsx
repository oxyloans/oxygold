import { useEffect, useState } from 'react';
import { listLuckyDraws } from './campaignApi';
import type { DrawView } from './operations';
import { Select } from './ui/input';

export interface DrawChoices {
  draws: DrawView[];
  loading: boolean;
  error?: string;
  reload: () => void;
}

export function useDrawChoices(campaignId?: string | number): DrawChoices {
  const [state, setState] = useState<{
    key: string;
    draws: DrawView[];
    error?: string;
  }>();
  const [tick, setTick] = useState(0);
  const key = campaignId ? String(campaignId) : '';

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    listLuckyDraws(key, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ key, draws: Array.isArray(data) ? data : [] });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setState({
            key,
            draws: [],
            error:
              err instanceof Error
                ? err.message
                : 'Unable to load lucky draws.',
          });
        }
      });
    return () => controller.abort();
  }, [key, tick]);

  const current = state?.key === key ? state : undefined;
  return {
    draws: current?.draws ?? [],
    loading: Boolean(key && !current),
    error: current?.error,
    reload: () => {
      setState(undefined);
      setTick((t) => t + 1);
    },
  };
}

export function DrawPicker({
  choices,
  value,
  onChange,
  label = 'Lucky Draw',
  allowAll = false,
}: {
  choices: DrawChoices;
  value: string;
  onChange: (luckyDrawId: string) => void;
  label?: string;
  allowAll?: boolean;
}) {
  return (
    <div className="max-w-md space-y-1.5">
      <label className="block text-xs font-semibold text-[#3a2b56]">
        {label}
      </label>
      <Select
        value={value}
        disabled={choices.loading}
        onChange={(e) => onChange(e.target.value)}
      >
        {allowAll ? (
          <option value="">All lucky draws</option>
        ) : (
          <option value="">
            {choices.loading ? 'Loading lucky draws…' : 'Choose a lucky draw'}
          </option>
        )}
        {choices.draws.map((d) => {
          const cfg = d.configuration;
          const dateLabel = cfg.businessDate || `Draw #${cfg.sequenceNumber}`;
          return (
            <option key={cfg.id} value={String(cfg.id)}>
              #{cfg.sequenceNumber} · {dateLabel} ({cfg.status},{' '}
              {cfg.winnerCount} winners)
            </option>
          );
        })}
      </Select>
      {choices.error && (
        <p className="text-xs text-[#b42318]">{choices.error}</p>
      )}
    </div>
  );
}
