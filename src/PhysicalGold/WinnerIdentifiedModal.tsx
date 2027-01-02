import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Calendar, CheckCircle2, Clock, Crown, Gift, Lock, Mail, MapPin, Phone, ShieldCheck, Sparkles, Trophy, X } from "lucide-react";
import { SafeImage } from "./CampaignHeroCard";
import { LuckyDrawWheel } from "./LuckyDrawWheel";
import { NaturalFireworks } from "./NaturalFireworks";
import { formatMaskedEmail, formatMaskedMobile } from "./campaignCustomerUi";
import type { PublicParticipant, PublishedWinner, RankReward } from "./physicalGoldService";

export interface IdentifiedWinnerInfo {
  rank: number;
  name: string;
  entryLabel: string;
  publishedAt?: string | null;
  address?: string | null;
  email?: string | null;
  mobileNumber?: string | null;
  rewardName?: string | null;
  rewardMeta?: string | null;
  rewardImageUrl?: string | null;
}

const fmtIstDateTime = (d?: string | null) => {
  if (!d) return "—";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const getRewardImage = (r?: RankReward): string | null => {
  if (!r) return null;
  const anyR = r as unknown as Record<string, unknown>;
  const candidates = [
    anyR.primaryImageUrl,
    anyR.imageUrl,
    anyR.productImageUrl,
    anyR.thumbnailUrl,
    Array.isArray(anyR.imageUrls) ? anyR.imageUrls[0] : null,
    Array.isArray(anyR.images) ? anyR.images[0] : null,
  ];
  const found = candidates.find((v) => typeof v === "string" && v.trim());
  return typeof found === "string" ? found : null;
};

const getRewardMeta = (r?: RankReward): string => {
  if (!r) return "";
  return [
    r.metal,
    r.purity,
    r.weightGrams != null ? `${r.weightGrams}g` : null,
    r.quantity != null ? `Qty ${r.quantity}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

export function buildIdentifiedWinner(
  winner: PublishedWinner | undefined,
  participant: PublicParticipant | undefined,
  rewards: RankReward[],
): IdentifiedWinnerInfo {
  const rank = winner?.rank ?? 1;
  const matchedReward = rewards.find((r) => r.rank === rank) ?? rewards[0];
  const rewardMeta = winner
    ? [
        winner.rewardMetal,
        winner.rewardPurity,
        winner.rewardUnitWeightGrams != null
          ? `${winner.rewardUnitWeightGrams}g × ${winner.rewardQuantity}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : getRewardMeta(matchedReward);

  return {
    rank,
    name: winner?.winnerName?.trim() || winner?.maskedWinnerName || participant?.maskedName || "Official Winner",
    entryLabel: winner?.publicWinnerId
      ? `Entry #${winner.publicWinnerId}`
      : participant
        ? `Entry #${participant.publicParticipantId}`
        : "Verified Entry",
    publishedAt: winner?.publishedAt ?? null,
    address: winner?.address ?? null,
    email: formatMaskedEmail(winner?.email),
    mobileNumber: formatMaskedMobile(winner?.mobileNumber),
    rewardName: winner?.rewardProductName || matchedReward?.productName || null,
    rewardMeta: rewardMeta || null,
    rewardImageUrl: getRewardImage(matchedReward),
  };
}

export function WinnerIdentifiedModal({
  winner,
  isCurrentUserWinner = false,
  claimAvailable = false,
  onClaimPrize,
  onClose,
}: {
  winner: IdentifiedWinnerInfo;
  isCurrentUserWinner?: boolean;
  claimAvailable?: boolean;
  onClaimPrize?: () => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="og-winner-modal-mask"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="og-winner-modal-title"
    >
      <motion.div
        className="og-winner-modal-card"
        onClick={(e) => e.stopPropagation()}
        initial={reduced ? false : { opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="og-winner-modal-hero">
          {!reduced && <NaturalFireworks variant="card" />}
          <button
            type="button"
            className="og-winner-modal-close"
            onClick={onClose}
            aria-label="Close winner modal"
          >
            <X size={18} />
          </button>
          <div className="og-winner-modal-hero-inner">
            <span className="og-winner-modal-rank">
              <Crown size={13} /> {isCurrentUserWinner ? `YOU WON · Rank #${winner.rank}` : `Rank #${winner.rank} Official Winner`}
            </span>
            <div className="og-winner-modal-trophy">
              <Trophy size={30} strokeWidth={1.8} />
            </div>
            <h2 id="og-winner-modal-title">{isCurrentUserWinner ? "Congratulations!" : winner.name}</h2>
            <p className="og-winner-modal-entry">{isCurrentUserWinner ? `${winner.name} · ${winner.entryLabel}` : winner.entryLabel}</p>
          </div>
        </div>

        <div className="og-winner-modal-body">
          {winner.rewardName && (
            <div className="og-winner-modal-prize">
              <div className="og-winner-modal-prize-img">
                <SafeImage
                  src={winner.rewardImageUrl}
                  alt={winner.rewardName}
                  fallback={<Gift size={24} />}
                />
              </div>
              <div className="min-w-0">
                <span>Awarded Prize</span>
                <strong>{winner.rewardName}</strong>
                {winner.rewardMeta && <small>{winner.rewardMeta}</small>}
              </div>
            </div>
          )}

          {(winner.publishedAt || winner.address || winner.email || winner.mobileNumber) && (
            <dl className="og-winner-modal-meta">
              {winner.publishedAt && (
                <div>
                  <dt><Calendar size={13} /> Announced</dt>
                  <dd>{fmtIstDateTime(winner.publishedAt)}</dd>
                </div>
              )}
              {winner.address && (
                <div>
                  <dt><MapPin size={13} /> Location</dt>
                  <dd>{winner.address}</dd>
                </div>
              )}
              {winner.email && (
                <div>
                  <dt><Mail size={13} /> Email</dt>
                  <dd>{winner.email}</dd>
                </div>
              )}
              {winner.mobileNumber && (
                <div>
                  <dt><Phone size={13} /> Mobile</dt>
                  <dd>{winner.mobileNumber}</dd>
                </div>
              )}
            </dl>
          )}

          <div className="og-winner-modal-verified">
            <ShieldCheck size={15} /> Official Verified Lucky Draw Winner
          </div>

          {isCurrentUserWinner && onClaimPrize ? (
            <div className="flex flex-col gap-2">
              <button type="button" className="og-button og-gold og-winner-modal-btn" onClick={onClaimPrize}>
                {claimAvailable ? "Claim Prize Now" : "View Prize Status"} <ArrowRight size={16} />
              </button>
              <button type="button" className="og-button og-outline og-winner-modal-btn" onClick={onClose}>
                Close
              </button>
            </div>
          ) : (
            <button type="button" className="og-button og-gold og-winner-modal-btn" onClick={onClose}>
              Done
            </button>
          )}
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}

export type LiveDrawModalPhase = "waiting" | "countdown" | "preparing" | "spinning" | "locked" | "winner";

/**
 * Honest timed live draw modal:
 * - If NO winner is published yet (admin draws manually): shows a sleek "Waiting for Admin Draw"
 *   room with NO fake timer. The instant `winner` arrives, it upgrades automatically into:
 *   1) 12s countdown -> 2) 2s preparing pause -> 3) Spinning wheel (8.2s) ->
 *   4) Locked winner celebration (1.8s) -> 5) Winner card + 4s auto-close.
 * Clicking Close / Escape / backdrop closes immediately at any point.
 */
const formatElapsedShort = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

export function LiveDrawRevealModal({
  campaignName,
  winner,
  participants,
  participantsTotal,
  rewards,
  scheduledDrawAt,
  serverNow,
  countdownSec = 12,
  prepSec = 2,
  spinDurationSec = 30,
  autoCloseSec = 4,
  isCurrentUserWinner = false,
  claimAvailable = false,
  onClaimPrize,
  onViewDetails,
  onClose,
}: {
  campaignName: string;
  winner?: PublishedWinner;
  participants: PublicParticipant[];
  participantsTotal?: number;
  rewards: RankReward[];
  scheduledDrawAt?: string | null;
  serverNow?: number;
  countdownSec?: number;
  prepSec?: number;
  spinDurationSec?: number;
  autoCloseSec?: number;
  isCurrentUserWinner?: boolean;
  claimAvailable?: boolean;
  onClaimPrize?: () => void;
  onViewDetails?: () => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const hasWinner = Boolean(winner);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [phase, setPhase] = useState<LiveDrawModalPhase>(() =>
    hasWinner ? (reduced ? "winner" : "countdown") : "waiting",
  );
  const [countLeft, setCountLeft] = useState(countdownSec);
  const [closeLeft, setCloseLeft] = useState(autoCloseSec);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Seamlessly transition from honest "waiting" room -> timed draw reveal the moment admin draws a winner!
  useEffect(() => {
    if (phase === "waiting" && hasWinner) {
      setCountLeft(countdownSec);
      setPhase(reduced ? "winner" : "countdown");
    }
  }, [phase, hasWinner, reduced, countdownSec]);

  useEffect(() => {
    if (phase === "waiting") return undefined;

    if (reduced && hasWinner) {
      setPhase("winner");
      if (isCurrentUserWinner) return undefined;
      const id = window.setInterval(() => {
        setCloseLeft((c) => {
          if (c <= 1) {
            window.clearInterval(id);
            onCloseRef.current();
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }

    if (phase === "countdown") {
      setCountLeft(countdownSec);
      const id = window.setInterval(() => {
        setCountLeft((c) => {
          if (c <= 1) {
            window.clearInterval(id);
            setPhase("preparing");
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }

    if (phase === "preparing") {
      if (!hasWinner) {
        setPhase("waiting");
        return undefined;
      }
      const t = window.setTimeout(() => setPhase("spinning"), prepSec * 1000);
      return () => window.clearTimeout(t);
    }

    if (phase === "spinning") {
      const lockTimer = window.setTimeout(
        () => setPhase("locked"),
        Math.round(spinDurationSec * 1000),
      );
      return () => window.clearTimeout(lockTimer);
    }

    if (phase === "locked") {
      const winTimer = window.setTimeout(() => setPhase("winner"), 1800);
      return () => window.clearTimeout(winTimer);
    }

    if (phase === "winner") {
      // Never auto-close when the logged-in user personally won so they don't miss claiming!
      if (isCurrentUserWinner) return undefined;
      setCloseLeft(autoCloseSec);
      const id = window.setInterval(() => {
        setCloseLeft((c) => {
          if (c <= 1) {
            window.clearInterval(id);
            onCloseRef.current();
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }
    return undefined;
  }, [phase, hasWinner, reduced, countdownSec, prepSec, spinDurationSec, autoCloseSec, isCurrentUserWinner]);

  const info = buildIdentifiedWinner(winner, undefined, rewards);
  const pct = countdownSec > 0 ? Math.max(0, Math.min(100, (countLeft / countdownSec) * 100)) : 0;
  const entryCount = participantsTotal ?? participants.length;
  const drawAtMs = scheduledDrawAt ? Date.parse(scheduledDrawAt) : NaN;
  const effectiveNow = serverNow ?? Date.now();
  const preSecLeft = Number.isFinite(drawAtMs) ? Math.max(0, Math.ceil((drawAtMs - effectiveNow) / 1000)) : 0;
  const isPreTenSec = phase === "waiting" && preSecLeft > 0 && preSecLeft <= 10;
  const isPastDrawTime = phase === "waiting" && Number.isFinite(drawAtMs) && effectiveNow >= drawAtMs;
  const elapsedMs = isPastDrawTime ? Math.max(0, effectiveNow - drawAtMs) : 0;
  const prePct = Math.max(0, Math.min(100, (preSecLeft / 10) * 100));

  return createPortal(
    <div
      className="og-winner-modal-mask og-live-modal-mask"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Live Lucky Draw: ${campaignName}`}
    >
      {!reduced && (phase === "locked" || phase === "winner") && (
        <NaturalFireworks variant="screen" className="pointer-events-none fixed inset-0 h-full w-full z-[330]" />
      )}

      <motion.div
        className={`og-live-modal-card phase-${phase}`}
        onClick={(e) => e.stopPropagation()}
        initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="og-live-modal-hero">
          {!reduced && phase !== "waiting" && <NaturalFireworks variant="card" />}
          <button
            type="button"
            className="og-winner-modal-close"
            onClick={onClose}
            aria-label="Close draw modal"
          >
            <X size={18} />
          </button>

          <div className="og-live-modal-inner">
            <span className={`og-live-beacon ${phase === "waiting" && !isPreTenSec && !isPastDrawTime ? "" : "is-pulsing"}`}>
              <i aria-hidden="true" />
              {phase === "waiting"
                ? isPreTenSec
                  ? `DRAW OPENING IN ${preSecLeft}S`
                  : isPastDrawTime
                    ? "LIVE · OFFICIAL DRAW"
                    : "AWAITING OFFICIAL DRAW"
                : phase === "countdown"
                  ? "DRAW OPENING"
                  : phase === "preparing"
                    ? "PREPARING WHEEL"
                    : phase === "spinning"
                      ? "SPINNING LIVE"
                      : phase === "locked"
                        ? "WINNER LOCKED"
                        : `RANK #${info.rank} WINNER`}
            </span>
            <p className="og-live-modal-campaign">{campaignName}</p>

            {phase === "waiting" && (
              <>
                <div className="og-stepper" style={{ margin: "6px auto 14px", maxWidth: 420 }}>
                  <div className={isPastDrawTime ? "done" : "current"}>
                    <span><CheckCircle2 size={16} /></span>
                    <small>Awaiting Draw</small>
                  </div>
                  <div className={isPastDrawTime ? "current" : ""}>
                    <span><Sparkles size={16} /></span>
                    <small>Drawing / Reveal</small>
                  </div>
                  <div>
                    <span><Trophy size={16} /></span>
                    <small>Winner Announced</small>
                  </div>
                </div>

                {isPreTenSec ? (
                  <>
                    <div className="og-live-countdown-ring" style={{ ["--og-ring-pct" as string]: `${prePct}%` }}>
                      <div className="og-live-countdown-core">
                        <strong>{preSecLeft}</strong>
                        <span>SEC</span>
                      </div>
                    </div>
                    <h2>Draw Opening Soon!</h2>
                    <p className="og-live-modal-sub">
                      The official draw begins in {preSecLeft}s — stay right here!
                    </p>
                  </>
                ) : isPastDrawTime ? (
                  <>
                    <div className="og-live-wait-emblem">
                      <span className="og-draw-orbit" aria-hidden="true" />
                      <Sparkles size={30} strokeWidth={1.7} />
                    </div>
                    <h2>Draw in progress</h2>
                    <p className="og-live-modal-sub">
                      The draw is happening now — hang tight while we pick the winner!
                    </p>
                    <div className="og-draw-status-row" style={{ marginTop: 10 }}>
                      <div className="og-wait-status is-live">
                        <Clock size={15} /> Waiting for winner publication
                      </div>
                      {elapsedMs > 0 && (
                        <span className="og-elapsed-pill" aria-label="Elapsed time since scheduled draw">
                          Elapsed {formatElapsedShort(elapsedMs)}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="og-live-wait-emblem">
                      <span className="og-draw-orbit" aria-hidden="true" />
                      <Trophy size={30} strokeWidth={1.7} />
                    </div>
                    <h2>Waiting for Admin to Start Draw</h2>
                    <p className="og-live-modal-sub">
                      Verified participants are safely locked. The spinning wheel will open automatically the moment the official draw is triggered.
                    </p>
                  </>
                )}

                {info.rewardName && (
                  <span className="og-live-prize-chip">
                    <Crown size={12} /> Rank #{info.rank}: {info.rewardName}
                  </span>
                )}
                <div className="og-live-wait-meta">
                  <span className="og-draw-lock">
                    <ShieldCheck size={14} /> {entryCount} verified {entryCount === 1 ? "participant" : "participants"} locked
                  </span>
                </div>
                <div className="og-live-modal-actions">
                  {onViewDetails && (
                    <button type="button" className="og-button og-gold" onClick={onViewDetails}>
                      Full Draw Details <ArrowRight size={15} />
                    </button>
                  )}
                  <button type="button" className="og-button og-draw-refresh" onClick={onClose}>
                    Close
                  </button>
                </div>
              </>
            )}

            {phase === "countdown" && (
              <>
                <div className="og-live-countdown-ring" style={{ ["--og-ring-pct" as string]: `${pct}%` }}>
                  <div className="og-live-countdown-core">
                    <strong>{countLeft}</strong>
                    <span>SEC</span>
                  </div>
                </div>
                <h2>Lucky Draw Starting Soon</h2>
                <p className="og-live-modal-sub">
                  Verified participants are locked. The official spinning wheel launches automatically.
                </p>
                {info.rewardName && (
                  <span className="og-live-prize-chip">
                    <Crown size={12} /> Rank #{info.rank}: {info.rewardName}
                  </span>
                )}
              </>
            )}

            {phase === "preparing" && (
              <>
                <div className="og-live-prep-badge">
                  <Sparkles size={32} />
                </div>
                <h2>Launching Draw Wheel…</h2>
                <p className="og-live-modal-sub">
                  Official backend-verified result received. Opening the golden wheel…
                </p>
                <div className="og-draw-lock">
                  <Clock size={14} /> Get ready!
                </div>
              </>
            )}

            {(phase === "spinning" || phase === "locked") && (
              <>
                <h2>{phase === "locked" ? "Official Winner Verified!" : "Spinning to the Winner…"}</h2>
                <LuckyDrawWheel
                  participants={participants}
                  winner={winner}
                  locked={phase === "locked"}
                  reduced={Boolean(reduced)}
                  spinDurationSec={spinDurationSec}
                />
                <span className="og-draw-lock">
                  <Lock size={14} /> Official backend-confirmed result
                </span>
              </>
            )}

            {phase === "winner" && (
              <>
                <div className="og-winner-modal-trophy">
                  <Trophy size={32} strokeWidth={1.8} />
                </div>
                <h2>{isCurrentUserWinner ? "Congratulations! You Won!" : info.name}</h2>
                <p className="og-winner-modal-entry">
                  {isCurrentUserWinner ? `Rank #${info.rank} · ${info.entryLabel}` : info.entryLabel}
                </p>
                {(info.email || info.mobileNumber || info.address) && (
                  <dl className="og-winner-modal-meta w-full text-left" style={{ marginTop: 4 }}>
                    {info.address && (
                      <div>
                        <dt><MapPin size={13} /> Location</dt>
                        <dd>{info.address}</dd>
                      </div>
                    )}
                    {info.email && (
                      <div>
                        <dt><Mail size={13} /> Email</dt>
                        <dd>{info.email}</dd>
                      </div>
                    )}
                    {info.mobileNumber && (
                      <div>
                        <dt><Phone size={13} /> Mobile</dt>
                        <dd>{info.mobileNumber}</dd>
                      </div>
                    )}
                  </dl>
                )}
                {info.rewardName && (
                  <div className="og-live-modal-winner-prize">
                    <div className="og-winner-modal-prize-img">
                      <SafeImage
                        src={info.rewardImageUrl}
                        alt={info.rewardName}
                        fallback={<Gift size={22} />}
                      />
                    </div>
                    <div className="min-w-0 text-left">
                      <span>Rank #{info.rank} Awarded Prize</span>
                      <strong>{info.rewardName}</strong>
                      {info.rewardMeta && <small>{info.rewardMeta}</small>}
                    </div>
                  </div>
                )}
                <div className="og-live-modal-actions">
                  {isCurrentUserWinner && onClaimPrize ? (
                    <button type="button" className="og-button og-gold" onClick={onClaimPrize}>
                      {claimAvailable ? "Claim Prize Now" : "View Prize Status"} <ArrowRight size={15} />
                    </button>
                  ) : (
                    <span className="og-auto-close-pill">
                      <Clock size={13} /> Closing in {closeLeft}s
                    </span>
                  )}
                  <button type="button" className="og-button og-draw-refresh" onClick={onClose}>
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
