import { useMemo } from "react";
import { motion } from "framer-motion";
import { Crown, Sparkles, Trophy } from "lucide-react";
import type { PublicParticipant, PublishedWinner } from "./physicalGoldService";

const WHEEL_COLORS = ["#171207", "#2b1f09", "#0f2920", "#3a290b"];

export function buildWheelSlices(
  participants: PublicParticipant[],
  winner?: PublishedWinner,
): { slices: Array<{ id: string; label: string; isWinner: boolean }>; winnerIndex: number } {
  const winnerLabel = winner?.winnerName?.trim() || winner?.maskedWinnerName || "Winner";
  const winnerId = winner ? `win-${winner.rank}-${winner.publicWinnerId}` : "win-0";
  const pool: Array<{ id: string; label: string; isWinner: boolean }> = [];
  const seen = new Set<string>();

  for (const p of participants) {
    if (winner && (p.maskedName === winner.maskedWinnerName || (winner.winnerName && p.maskedName === winner.winnerName)) && seen.size === 0) {
      seen.add(p.maskedName);
      continue;
    }
    pool.push({
      id: `p-${p.publicParticipantId}`,
      label: p.maskedName,
      isWinner: false,
    });
  }

  const slices: Array<{ id: string; label: string; isWinner: boolean }> = [
    { id: winnerId, label: winnerLabel, isWinner: true },
    ...pool,
  ];
  let padIdx = 0;
  while (slices.length < 6) {
    const fallback =
      pool.length > 0
        ? pool[padIdx % pool.length]
        : { id: `slot-${padIdx}`, label: `Entry #${padIdx + 1}`, isWinner: false };
    slices.push({
      id: `pad-${padIdx}-${fallback.id}`,
      label: fallback.label,
      isWinner: false,
    });
    padIdx += 1;
  }

  const targetIdx = Math.min(2, slices.length - 1);
  const [winSlice] = slices.splice(0, 1);
  slices.splice(targetIdx, 0, winSlice);

  return { slices, winnerIndex: targetIdx };
}

export function LuckyDrawWheel({
  participants,
  winner,
  locked,
  reduced,
  spinDurationSec = 8.2,
}: {
  participants: PublicParticipant[];
  winner?: PublishedWinner;
  locked: boolean;
  reduced: boolean;
  spinDurationSec?: number;
}) {
  const { slices, winnerIndex } = useMemo(
    () => buildWheelSlices(participants, winner),
    [participants, winner],
  );
  const count = slices.length;
  const sliceDeg = 360 / count;
  const targetRotation = useMemo(
    () => 6 * 360 + (360 - (winnerIndex * sliceDeg + sliceDeg / 2)),
    [winnerIndex, sliceDeg],
  );

  const cx = 170;
  const cy = 170;
  const r = 148;
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const polar = (radius: number, deg: number) => ({
    x: cx + radius * Math.cos(toRad(deg)),
    y: cy + radius * Math.sin(toRad(deg)),
  });

  const bulbCount = 24;
  const bulbs = Array.from({ length: bulbCount }, (_, i) => polar(158, (i * 360) / bulbCount));

  return (
    <div className={`og-wheel-stage ${locked ? "is-locked" : ""}`} aria-label="Lucky draw spinning wheel">
      <div className={`og-wheel-pointer ${!reduced && !locked ? "is-ticking" : ""}`} aria-hidden="true" />
      <div className="og-wheel-bezel">
        <motion.svg
          viewBox="0 0 340 340"
          className="og-wheel-svg"
          initial={reduced ? { rotate: targetRotation } : { rotate: 0 }}
          animate={{ rotate: targetRotation }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: spinDurationSec, ease: [0.12, 0.88, 0.16, 1] }
          }
        >
          <defs>
            <linearGradient id="ogWinnerSliceGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#d4af37" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
            <radialGradient id="ogHubGrad" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#d4af37" />
              <stop offset="100%" stopColor="#78350f" />
            </radialGradient>
          </defs>

          {slices.map((slice, i) => {
            const startDeg = i * sliceDeg;
            const endDeg = startDeg + sliceDeg;
            const p1 = polar(r, startDeg);
            const p2 = polar(r, endDeg);
            const largeArc = sliceDeg > 180 ? 1 : 0;
            const pathD = `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
            const midDeg = startDeg + sliceDeg / 2;
            const isWin = locked && i === winnerIndex;
            const fill = isWin ? "url(#ogWinnerSliceGrad)" : WHEEL_COLORS[i % WHEEL_COLORS.length];
            const label = slice.label.length > 13 ? `${slice.label.slice(0, 12)}…` : slice.label;

            return (
              <g key={slice.id}>
                <path
                  d={pathD}
                  fill={fill}
                  stroke={isWin ? "#fef08a" : "#d4af37"}
                  strokeWidth={isWin ? 2.5 : 1.1}
                  strokeOpacity={isWin ? 1 : 0.55}
                />
                <g transform={`translate(${cx} ${cy}) rotate(${midDeg - 90})`}>
                  <text
                    x={92}
                    y={4}
                    textAnchor="middle"
                    fill={isWin ? "#1a1200" : "#fef3c7"}
                    fontSize={
                      count > 24
                        ? "7.5"
                        : count > 16
                          ? "8.5"
                          : count > 8
                            ? "10"
                            : "11.5"
                    }
                    fontWeight={isWin ? "800" : "600"}
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {label}
                  </text>
                </g>
              </g>
            );
          })}

          <circle cx={cx} cy={cy} r={154} fill="none" stroke="#d4af37" strokeWidth="10" />
          <circle cx={cx} cy={cy} r={149} fill="none" stroke="#fde68a" strokeWidth="1" strokeOpacity="0.6" />
          {bulbs.map((b, i) => (
            <circle
              key={i}
              cx={b.x}
              cy={b.y}
              r={i % 2 === 0 ? 3 : 2.2}
              fill={i % 2 === 0 ? "#fef9c3" : "#f59e0b"}
            />
          ))}

          <circle cx={cx} cy={cy} r={34} fill="url(#ogHubGrad)" stroke="#1a1200" strokeWidth="3" />
          <circle cx={cx} cy={cy} r={24} fill="#161106" stroke="#fde68a" strokeWidth="1.2" strokeOpacity="0.7" />
        </motion.svg>
        <div className="og-wheel-hub-icon" aria-hidden="true">
          {locked ? <Trophy size={22} /> : <Sparkles size={22} />}
        </div>
      </div>
      {locked && winner && (
        <motion.div
          className="og-wheel-winner-tag"
          initial={reduced ? false : { opacity: 0, scale: 0.9, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.35 }}
        >
          <Crown size={14} /> Winner: <strong>{winner.winnerName?.trim() || winner.maskedWinnerName}</strong>
        </motion.div>
      )}
    </div>
  );
}
