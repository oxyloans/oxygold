import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Sparkles, Trophy } from "lucide-react";
import type { PublicParticipant, PublishedWinner } from "./physicalGoldService";

const WHEEL_COLORS = [
  "url(#ogSlicePurple)",
  "url(#ogSliceMidnight)",
  "url(#ogSliceEmerald)",
  "url(#ogSliceAmberDark)",
];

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
    if (seen.has(`id:${p.publicParticipantId}`)) continue;
    seen.add(`id:${p.publicParticipantId}`);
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

  const targetIdx = slices.length > 1 ? Math.min(2, slices.length - 1) : 0;
  if (targetIdx > 0) {
    const [winSlice] = slices.splice(0, 1);
    slices.splice(targetIdx, 0, winSlice);
  }

  return { slices, winnerIndex: targetIdx };
}

export function buildPreviewWheelSlices(
  participants: PublicParticipant[],
): Array<{ id: string; label: string; isWinner: boolean }> {
  const seen = new Set<number>();
  const slices: Array<{ id: string; label: string; isWinner: boolean }> = [];
  for (const p of participants) {
    if (seen.has(p.publicParticipantId)) continue;
    seen.add(p.publicParticipantId);
    slices.push({
      id: `p-${p.publicParticipantId}`,
      label: p.maskedName,
      isWinner: false,
    });
  }
  return slices;
}

export function LuckyDrawWheel({
  participants,
  winner,
  locked,
  reduced,
  spinDurationSec = 30,
  previewOnly = false,
}: {
  participants: PublicParticipant[];
  winner?: PublishedWinner;
  locked: boolean;
  reduced: boolean;
  spinDurationSec?: number;
  previewOnly?: boolean;
}) {
  const [hoveredSlice, setHoveredSlice] = useState<{ label: string; isWinner: boolean } | null>(null);
  const { slices, winnerIndex } = useMemo(
    () =>
      previewOnly
        ? { slices: buildPreviewWheelSlices(participants), winnerIndex: -1 }
        : buildWheelSlices(participants, winner),
    [participants, winner, previewOnly],
  );
  const count = slices.length;
  const sliceDeg = count > 0 ? 360 / count : 360;
  const finalOffset = useMemo(
    () => (winnerIndex >= 0 ? 360 - (winnerIndex * sliceDeg + sliceDeg / 2) : 0),
    [winnerIndex, sliceDeg],
  );
  const totalSpins = spinDurationSec >= 20 ? 14 : 6;
  const targetRotation = useMemo(
    () => (previewOnly ? 0 : totalSpins * 360 + finalOffset),
    [previewOnly, totalSpins, finalOffset],
  );
  const rotationKeyframes = useMemo(
    () =>
      spinDurationSec >= 20
        ? [
            0,
            4.2 * 360,
            4.8 * 360,
            8.6 * 360,
            9.3 * 360,
            12.6 * 360,
            targetRotation,
          ]
        : targetRotation,
    [spinDurationSec, targetRotation],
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

  const noSpin = reduced || previewOnly;
  const topBannerWinner =
    locked && winner
      ? winner.winnerName?.trim() || winner.maskedWinnerName
      : hoveredSlice?.isWinner
        ? hoveredSlice.label
        : null;

  return (
    <div className="group flex w-full flex-col items-center">
      {/* Top Winner / Hover Pill — sits cleanly above the wheel & pointer */}
      <div className="mb-1 flex min-h-[32px] items-center justify-center">
        {(topBannerWinner || hoveredSlice) && (
          <motion.div
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/80 bg-gradient-to-r from-[#26124A]/95 via-[#3B1B70]/95 to-[#26124A]/95 px-4 py-1 text-xs font-bold text-[#FEF08A] shadow-[0_8px_22px_rgba(212,175,55,0.35)] backdrop-blur-sm transition-transform duration-200 group-hover:-translate-y-0.5"
            initial={reduced ? false : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: reduced ? 0 : 0.22 }}
          >
            {topBannerWinner ? (
              <>
                <Crown size={13} className="shrink-0 text-[#FDE047]" />
                <span>Winner:</span>
                <strong className="text-white">{topBannerWinner}</strong>
              </>
            ) : (
              <>
                <Sparkles size={12} className="shrink-0 text-[#FDE047]" />
                <span>Participant:</span>
                <strong className="text-white">{hoveredSlice?.label}</strong>
              </>
            )}
          </motion.div>
        )}
      </div>

      <div
        className={`og-wheel-stage ${locked ? "is-locked" : ""}`}
        aria-label={previewOnly ? "Lucky draw participants wheel" : "Lucky draw spinning wheel"}
      >
        <div className={`og-wheel-pointer ${!noSpin && !locked ? "is-ticking" : ""}`} aria-hidden="true" />
        <div className="og-wheel-bezel relative shadow-[0_22px_50px_rgba(0,0,0,0.6),0_0_32px_rgba(212,175,55,0.24)] transition-transform duration-300 group-hover:scale-[1.01]">
          <motion.svg
            viewBox="0 0 340 340"
            className="og-wheel-svg"
            initial={noSpin ? { rotate: targetRotation } : { rotate: 0 }}
            animate={{ rotate: noSpin ? targetRotation : rotationKeyframes }}
            transition={
              noSpin
                ? { duration: 0 }
                : spinDurationSec >= 20
                  ? {
                      duration: spinDurationSec,
                      times: [0, 0.22, 0.333, 0.48, 0.667, 0.8, 1],
                      ease: ["easeOut", "easeInOut", "easeIn", "easeOut", "easeIn", "easeOut"],
                    }
                  : { duration: spinDurationSec, ease: [0.12, 0.88, 0.16, 1] }
            }
          >
            <defs>
              <linearGradient id="ogWinnerSliceGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#eab308" />
                <stop offset="100%" stopColor="#a16207" />
              </linearGradient>
              <linearGradient id="ogBezelGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="45%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="#78350f" />
              </linearGradient>
              <linearGradient id="ogSlicePurple" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#351968" />
                <stop offset="100%" stopColor="#180a33" />
              </linearGradient>
              <linearGradient id="ogSliceMidnight" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#232a47" />
                <stop offset="100%" stopColor="#101324" />
              </linearGradient>
              <linearGradient id="ogSliceEmerald" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#144435" />
                <stop offset="100%" stopColor="#091f18" />
              </linearGradient>
              <linearGradient id="ogSliceAmberDark" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#4a340e" />
                <stop offset="100%" stopColor="#1f1505" />
              </linearGradient>
              <radialGradient id="ogHubGrad" cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="55%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="#78350f" />
              </radialGradient>
              <radialGradient id="ogWheelSheen" cx="32%" cy="24%" r="68%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
                <stop offset="55%" stopColor="#ffffff" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
              </radialGradient>
            </defs>

          {count === 0 ? (
            <g>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={WHEEL_COLORS[0]}
                stroke="#d4af37"
                strokeWidth={1.5}
                strokeOpacity={0.55}
              />
              <text
                x={cx}
                y={cy - 54}
                textAnchor="middle"
                fill="#fef3c7"
                fontSize="12"
                fontWeight="600"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                No Participants Yet
              </text>
            </g>
          ) : (
            slices.map((slice, i) => {
              const startDeg = i * sliceDeg;
              const endDeg = startDeg + sliceDeg;
              const midDeg = startDeg + sliceDeg / 2;
              const isWin = locked && i === winnerIndex;
              const fill = isWin ? "url(#ogWinnerSliceGrad)" : WHEEL_COLORS[i % WHEEL_COLORS.length];
              const label = slice.label.length > 13 ? `${slice.label.slice(0, 12)}…` : slice.label;

              if (count === 1) {
                return (
                  <g
                    key={slice.id}
                    onMouseEnter={() => setHoveredSlice({ label: slice.label, isWinner: isWin })}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={fill}
                      stroke={isWin ? "#fef08a" : "#d4af37"}
                      strokeWidth={isWin ? 2.5 : 1.5}
                    />
                    <text
                      x={cx}
                      y={cy - 76}
                      textAnchor="middle"
                      fill={isWin ? "#1a1200" : "#fef3c7"}
                      fontSize="13"
                      fontWeight={isWin ? "800" : "700"}
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      {label}
                    </text>
                  </g>
                );
              }

              const p1 = polar(r, startDeg);
              const p2 = polar(r, endDeg);
              const largeArc = sliceDeg > 180 ? 1 : 0;
              const pathD = `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;

              const flipText = midDeg > 90 && midDeg < 270;
              return (
                <g
                  key={slice.id}
                  onMouseEnter={() => setHoveredSlice({ label: slice.label, isWinner: isWin })}
                  onMouseLeave={() => setHoveredSlice(null)}
                  style={{ cursor: "pointer" }}
                >
                  <path
                    d={pathD}
                    fill={fill}
                    stroke={isWin ? "#fef08a" : "#d4af37"}
                    strokeWidth={isWin ? 2.5 : 1.1}
                    strokeOpacity={isWin ? 1 : 0.65}
                  />
                  <g transform={`translate(${cx} ${cy}) rotate(${flipText ? midDeg + 90 : midDeg - 90})`}>
                    <text
                      x={flipText ? -92 : 92}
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
            })
          )}

            <circle cx={cx} cy={cy} r={r} fill="url(#ogWheelSheen)" pointerEvents="none" />
            <circle cx={cx} cy={cy} r={154} fill="none" stroke="url(#ogBezelGrad)" strokeWidth="11" />
            <circle cx={cx} cy={cy} r={148} fill="none" stroke="#fef08a" strokeWidth="1.2" strokeOpacity="0.55" />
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
        {/* Grounded soft pedestal shadow */}
        <div
          aria-hidden="true"
          className="h-3 w-44 rounded-full bg-black/45 blur-md"
        />
      </div>
    </div>
  );
}
