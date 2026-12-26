import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
} from "lucide-react";
import {
  fetchMyParticipation,
  type MyParticipation,
} from "./physicalGoldService";
import type { LastCampaignOrder } from "./campaignCheckoutContext";
import "./campaignCustomer.css";

const GOLD_MOTES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 62 + (i % 3) * 28;
  return {
    id: i,
    x: Math.round(Math.cos(angle) * dist),
    y: Math.round(Math.sin(angle) * dist * 0.72),
    size: i % 3 === 0 ? 5 : 3.5,
    delay: 0.35 + (i % 5) * 0.05,
  };
});

export interface CampaignEntryMintProps {
  order: Pick<LastCampaignOrder, "campaignId" | "campaignName"> & { drawId: number; minimumWeightGrams?: number };
  onViewDraw: (campaignId: number, drawId?: number | null) => void;
  onShopMore: (campaignId: number) => void;
}

export function CampaignEntryMint({
  order,
  onViewDraw,
  onShopMore,
}: CampaignEntryMintProps) {
  const reduced = useReducedMotion();
  const [participation, setParticipation] = useState<MyParticipation | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyParticipation(order.campaignId, order.drawId);
      setParticipation(res.campaignId === order.campaignId && res.drawId === order.drawId ? res : null);
    } catch {
      setParticipation(null);
    } finally {
      setLoading(false);
    }
  }, [order.campaignId, order.drawId]);

  useEffect(() => {
    void load();
  }, [load]);

  const qualified =
    participation?.eligibilityStatus === "QUALIFIED" ||
    Boolean(participation?.entryCode);
  const minWeight =
    participation?.minimumWeightGrams ?? order.minimumWeightGrams ?? 0;
  const verifiedWeight = participation?.verifiedQualifyingWeight ?? 0;
  const remainingWeight =
    participation?.remainingWeight ?? Math.max(0, minWeight - verifiedWeight);
  const progressPct =
    minWeight > 0 ? Math.max(0, Math.min(100, (verifiedWeight / minWeight) * 100)) : qualified ? 100 : 0;

  const handleCopy = async () => {
    if (!participation?.entryCode) return;
    try {
      await navigator.clipboard.writeText(participation.entryCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <motion.section
      className="og-mint-card"
      aria-label="Campaign Entry Confirmation"
      initial={reduced ? false : { opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Subtle gold foil motes (skipped under reduced motion) */}
      {!reduced && qualified && (
        <div className="og-mint-motes" aria-hidden="true">
          {GOLD_MOTES.map((m) => (
            <motion.span
              key={m.id}
              className="og-mint-mote"
              style={{ width: m.size, height: m.size }}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
              animate={{
                x: m.x,
                y: m.y,
                opacity: [0, 0.95, 0],
                scale: [0.4, 1.15, 0.5],
              }}
              transition={{
                duration: 1.45,
                delay: m.delay,
                ease: "easeOut",
              }}
            />
          ))}
        </div>
      )}

      {/* One-shot diagonal metallic foil sheen */}
      {!reduced && <span className="og-mint-sheen" aria-hidden="true" />}

      <div className="og-mint-head">
        <motion.div
          className="og-mint-seal"
          initial={reduced ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.38, delay: reduced ? 0 : 0.08 }}
        >
          {qualified ? (
            <Sparkles size={19} aria-hidden="true" />
          ) : (
            <Ticket size={19} aria-hidden="true" />
          )}
        </motion.div>
        <div className="og-mint-title-wrap">
          <span className="og-mint-eyebrow">
            {loading
              ? "Confirming Lucky Draw Entry"
              : qualified
                ? "Verified Entry Minted"
                : participation?.paymentVerificationPending
                  ? "Payment Syncing"
                  : "Campaign Progress Updated"}
          </span>
          <h3>{order.campaignName}</h3>
        </div>
        <span className={`og-mint-badge ${qualified ? "is-qualified" : ""}`}>
          {qualified ? (
            <>
              <CheckCircle2 size={13} aria-hidden="true" /> Qualified
            </>
          ) : (
            <>
              <Clock size={13} aria-hidden="true" />{" "}
              {loading ? "Checking" : "In Progress"}
            </>
          )}
        </span>
      </div>

      {/* Entry ticket stub */}
      {participation?.entryCode ? (
        <motion.div
          className="og-mint-ticket"
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.42, delay: reduced ? 0 : 0.25 }}
        >
          <span className="og-mint-notch og-mint-notch-l" aria-hidden="true" />
          <span className="og-mint-notch og-mint-notch-r" aria-hidden="true" />
          <div className="og-mint-ticket-meta">
            <span>Official Lucky Draw Entry</span>
            <strong className="og-mint-code">{participation.entryCode}</strong>
            <small>
              <ShieldCheck size={12} aria-hidden="true" />{" "}
              {verifiedWeight}g verified
              {participation.drawBusinessDate
                ? ` · Draw ${participation.drawBusinessDate}`
                : ""}
            </small>
          </div>
          <button
            type="button"
            className="og-mint-copy"
            onClick={() => void handleCopy()}
            aria-label="Copy entry code"
          >
            {copied ? (
              <>
                <Check size={13} aria-hidden="true" /> Copied
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" /> Copy
              </>
            )}
          </button>
        </motion.div>
      ) : (
        <div className="og-mint-progress">
          <div className="og-mint-progress-row">
            <span>
              {loading
                ? "Checking your verified weight…"
                : !participation ? "Entry details unavailable. Refresh to retry." : `${verifiedWeight}g / ${minWeight}g qualified`}
            </span>
            {!loading && remainingWeight > 0 && (
              <strong>{remainingWeight}g more to unlock ticket</strong>
            )}
          </div>
          <div
            className="og-mint-progress-track"
            role="progressbar"
            aria-valuenow={Math.round(progressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <motion.div
              initial={reduced ? false : { width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: reduced ? 0 : 0.7, delay: reduced ? 0 : 0.18, ease: "easeOut" }}
            />
          </div>
          {!loading && participation?.eligibilityMessage && (
            <p className="og-mint-note">{participation.eligibilityMessage}</p>
          )}
        </div>
      )}

      <div className="og-mint-actions">
        {order.drawId ? (
          <button
            type="button"
            className="og-button og-gold"
            onClick={() => onViewDraw(order.campaignId, order.drawId)}
          >
            <Trophy size={15} aria-hidden="true" /> Watch Live Draw{" "}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="og-button og-gold"
            onClick={() => onShopMore(order.campaignId)}
          >
            Shop Eligible Products <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="og-mint-refresh"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Refresh entry status"
        >
          <RefreshCw
            size={14}
            className={loading ? "animate-spin" : undefined}
            aria-hidden="true"
          />
          {loading ? "Syncing…" : "Refresh Status"}
        </button>
      </div>
    </motion.section>
  );
}
