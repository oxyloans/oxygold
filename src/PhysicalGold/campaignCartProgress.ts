import type { MyParticipation } from "./physicalGoldService";

export function campaignCartProgress(
  participation: MyParticipation, cartGrams: number,
) {
  const cumulative = participation.eligibilityMode === "CUMULATIVE";
  const verified = cumulative ? Number(participation.verifiedQualifyingWeight) : 0;
  const minimum = Number(participation.minimumWeightGrams);
  if (!Number.isFinite(verified) || verified < 0 || !Number.isFinite(minimum) || minimum <= 0) return null;
  const total = Number((verified + cartGrams).toFixed(6));
  const remaining = Math.max(0, Number((minimum - total).toFixed(6)));
  return { cumulative, verified, minimum, total, remaining };
}
