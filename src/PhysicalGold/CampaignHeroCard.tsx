import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Gift } from "lucide-react";
import type { CampaignBanner, CampaignSummary } from "./physicalGoldService";
import {
  STAGE_PRESENTATION,
  campaignCustomerStage,
  countdownParts,
  type CustomerStage,
} from "./campaignCustomerUi";

export function useServerClock(serverTime?: string | null) {
  const offset = useMemo(() => {
    const t = serverTime ? Date.parse(serverTime) : NaN;
    return Number.isFinite(t) ? t - Date.now() : 0;
  }, [serverTime]);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    setTick(Date.now());
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [offset]);
  return tick + offset;
}

export function SafeImage({
  src,
  alt,
  fallback,
  onError,
  ambientBackdrop = false,
  eager = false,
}: {
  src?: string | null;
  alt: string;
  fallback: ReactNode;
  onError?: () => void;
  ambientBackdrop?: boolean;
  eager?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return (
      <div className="og-img-fallback" aria-label={alt}>
        {fallback}
      </div>
    );
  }
  return (
    <>
      {ambientBackdrop && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="og-artwork-backdrop"
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : undefined}
        className={ambientBackdrop ? "og-artwork-fg" : undefined}
        onError={() => {
          setFailedSrc(src);
          onError?.();
        }}
      />
    </>
  );
}

export function CampaignArtwork({
  src,
  alt,
  title,
  sponsor,
  type,
  eager = false,
}: {
  src?: string | null;
  alt: string;
  title: string;
  sponsor?: string | null;
  type?: string;
  eager?: boolean;
}) {
  return (
    <div className="og-artwork">
      <SafeImage
        src={src}
        alt={alt}
        ambientBackdrop
        eager={eager}
        fallback={
          <div className="og-art-fallback">
            <div>
              <span>{sponsor || "OXYGOLD.AI"}</span>
              <strong>{title}</strong>
              <small>{type} Lucky Draw</small>
            </div>
            <div className="og-art-medallion">
              <Gift size={43} strokeWidth={1.25} />
            </div>
          </div>
        }
      />
    </div>
  );
}

export function StagePill({
  stage,
  label,
}: {
  stage: CustomerStage;
  label?: string | null;
}) {
  const p = STAGE_PRESENTATION[stage];
  return (
    <span className={`og-stage-pill ${p.tone}`}>
      <span />
      {label || p.label}
    </span>
  );
}

export function Countdown({
  target,
  now,
  urgentLabel,
}: {
  target?: string | null;
  now: number;
  urgentLabel?: string;
}) {
  const t = countdownParts(target, now);
  if (!t) return <div className="og-timer-missing">Schedule not available</div>;
  const isFinalTen = t.total > 0 && t.total <= 10;
  return (
    <div className="og-countdown-wrap">
      <div
        className={`og-countdown${isFinalTen ? " is-final-ten" : ""}`}
        aria-label="Time remaining"
      >
        {[
          { label: "Days", value: t.days },
          { label: "Hours", value: t.hours },
          { label: "Minutes", value: t.minutes },
          { label: "Seconds", value: t.seconds },
        ].map((item) => (
          <div key={item.label}>
            <strong key={isFinalTen && item.label === "Seconds" ? t.seconds : undefined}>
              {String(item.value).padStart(2, "0")}
            </strong>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      {isFinalTen && (
        <div className="og-countdown-urgent-pill" role="status" aria-live="polite">
          <i className="og-countdown-urgent-dot" aria-hidden="true" />
          <span>{urgentLabel || `Final ${t.total}s — Get ready!`}</span>
        </div>
      )}
    </div>
  );
}

export interface CampaignHeroCardProps {
  campaign: CampaignSummary;
  banners: CampaignBanner[];
  stage: CustomerStage;
  opensAt?: string | null;
  closesAt?: string | null;
  drawAt?: string | null;
  drawLabel?: string;
  now: number;
  ctaLabel: string;
  ctaDisabled?: boolean;
  showCtaArrow?: boolean;
  chips?: string[];
  onChipClick?: (chip: string) => void;
  customCta?: React.ReactNode;
  onCtaClick: () => void;
  onBannerClick?: () => void;
  className?: string;
}

export function CampaignHeroCard({
  campaign,
  banners,
  stage,
  opensAt,
  closesAt,
  drawAt,
  drawLabel = "Draw Starts In",
  now,
  ctaLabel,
  ctaDisabled = false,
  showCtaArrow = true,
  chips = [],
  onChipClick,
  customCta,
  onCtaClick,
  onBannerClick,
  className = "",
}: CampaignHeroCardProps) {
  const [bannerIndex, setBannerIndex] = useState(0);
  const [showDrawCountdown, setShowDrawCountdown] = useState(false);
  const reduced = useReducedMotion();

  const canFlipDrawCountdown = useMemo(() => {
    if (stage !== "ACTIVE" || !drawAt) return false;
    const drawMs = Date.parse(drawAt);
    if (!Number.isFinite(drawMs) || drawMs <= now) return false;
    const closeMs = closesAt ? Date.parse(closesAt) : NaN;
    return !Number.isFinite(closeMs) || Math.abs(drawMs - closeMs) > 1000;
  }, [stage, drawAt, closesAt, now]);

  useEffect(() => {
    setBannerIndex(0);
    setShowDrawCountdown(false);
  }, [campaign.campaignId, banners.length]);

  useEffect(() => {
    if (!canFlipDrawCountdown) {
      setShowDrawCountdown(false);
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setShowDrawCountdown((prev) => !prev);
    }, 5000);
    return () => window.clearInterval(id);
  }, [canFlipDrawCountdown]);

  const safeIndex = banners.length > 0 ? bannerIndex % banners.length : 0;
  const activeBanner = banners[safeIndex] ?? banners[0];
  const stageLabel =
    stage === campaignCustomerStage(campaign)
      ? campaign.customerStageLabel
      : undefined;

  return (
    <section
      className={`og-hero ${className}`.trim()}
      aria-label={campaign.name}
    >
      <div
        className={`og-hero-banner${onBannerClick ? " cursor-pointer" : ""}`}
        onClick={onBannerClick}
      >
        <CampaignArtwork
          src={activeBanner?.url}
          alt={activeBanner?.altText || campaign.name}
          title={campaign.name}
          sponsor={campaign.sponsorName}
          type={campaign.campaignType}
          eager
        />
        {banners.length > 1 && (
          <>
            <button
              type="button"
              className="og-banner-prev"
              aria-label="Previous banner"
              onClick={(e) => {
                e.stopPropagation();
                setBannerIndex(
                  (i) => (i - 1 + banners.length) % banners.length,
                );
              }}
            >
              <ChevronLeft size={21} />
            </button>
            <button
              type="button"
              className="og-banner-next"
              aria-label="Next banner"
              onClick={(e) => {
                e.stopPropagation();
                setBannerIndex((i) => (i + 1) % banners.length);
              }}
            >
              <ChevronRight size={21} />
            </button>
            <div className="og-banner-dots">
              {banners.map((banner, index) => (
                <button
                  aria-label={`Banner ${index + 1}`}
                  aria-pressed={index === safeIndex}
                  key={banner.bannerId}
                  className={index === safeIndex ? "selected" : ""}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBannerIndex(index);
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="og-hero-count">
        <StagePill stage={stage} label={stageLabel} />
        <h2>{campaign.name}</h2>
        {stage === "ACTIVE" || stage === "UPCOMING" ? (
          canFlipDrawCountdown ? (
            <div className="w-full" style={{ perspective: 700 }}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={showDrawCountdown ? "draw-time" : "purchase-time"}
                  className="flex flex-col items-center gap-1.5"
                  initial={reduced ? false : { rotateX: -75, opacity: 0, y: 4 }}
                  animate={{ rotateX: 0, opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { rotateX: 75, opacity: 0, y: -4 }}
                  transition={{ duration: reduced ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p
                    className={
                      showDrawCountdown
                        ? "inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/70 bg-gradient-to-r from-[#26124A] to-[#3B1B70] px-3 py-0.5 text-[11.5px] font-extrabold tracking-wide text-[#FDE047] shadow-xs"
                        : "text-[12px] font-semibold text-[#6B5B3E]"
                    }
                  >
                    {showDrawCountdown && <Clock size={12} className="shrink-0 text-[#FDE047]" />}
                    {showDrawCountdown ? drawLabel : "Purchase Closes In"}
                  </p>
                  <div
                    className={
                      showDrawCountdown
                        ? "w-full [&_.og-countdown>div]:border-[#D4AF37]/70 [&_.og-countdown>div]:bg-[#FFF9E6] [&_.og-countdown>div]:shadow-[0_3px_10px_rgba(212,175,55,0.22)] [&_.og-countdown_strong]:text-[#26124A]"
                        : "w-full"
                    }
                  >
                    <Countdown
                      target={showDrawCountdown ? drawAt : closesAt}
                      now={now}
                      urgentLabel={
                        showDrawCountdown
                          ? "Get ready — Lucky Draw begins in moments!"
                          : "Hurry — Final seconds to enter this draw!"
                      }
                    />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          ) : (
            <>
              <p>
                {stage === "UPCOMING" ? "Purchase Opens In" : "Purchase Closes In"}
              </p>
              <Countdown
                target={stage === "UPCOMING" ? opensAt : closesAt}
                now={now}
                urgentLabel={
                  stage === "UPCOMING"
                    ? "Get ready — Purchase opens in moments!"
                    : "Hurry — Final seconds to enter this draw!"
                }
              />
            </>
          )
        ) : (
          <p>
            {stage === "COMPLETED"
              ? "Campaign ended"
              : "The purchase window has closed."}
          </p>
        )}
        {chips.length > 0 && (
          <div className="og-hero-chips" aria-label="Campaign highlights">
            {chips.map((chip) => {
              const isParticipantChip =
                Boolean(onChipClick) && /\bparticipant/i.test(chip);
              return isParticipantChip ? (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onChipClick?.(chip)}
                  className="og-hero-chip cursor-pointer transition hover:border-[#C59B27] hover:bg-[#FAF3E0]"
                >
                  {chip}
                </button>
              ) : (
                <span key={chip} className="og-hero-chip">
                  {chip}
                </span>
              );
            })}
          </div>
        )}
        {customCta ? (
          customCta
        ) : (
          <button
            className="og-button og-gold"
            type="button"
            onClick={onCtaClick}
            disabled={ctaDisabled}
          >
            {ctaLabel} {showCtaArrow && <ArrowRight size={17} />}
          </button>
        )}
      </div>
    </section>
  );
}
