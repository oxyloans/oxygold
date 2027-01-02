import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Crown,
  Gift,
  Loader2,
  Mail,
  Phone,
  Search,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from "lucide-react";
import {
  fetchCampaignDetail,
  fetchCampaigns,
  fetchLuckyDrawResults,
  fetchPublicParticipants,
  type CampaignDetail,
  type CampaignSummary,
  type DrawScheduleItem,
  type PublicLuckyDrawResults,
  type PublicParticipant,
  type PublishedWinner,
} from "./physicalGoldService";
import { isPhysicalGoldUserLoggedIn } from "./CartContext";
import { shouldIncludeTestCampaigns } from "../Config";
import { useCampaignVisibility } from "./useCampaignVisibility";
import {
  campaignCustomerStage,
  countdownParts,
  formatMaskedEmail,
  formatMaskedMobile,
  publishedWinners,
  selectedDrawStage,
  winnerDisplayName,
} from "./campaignCustomerUi";
import { StagePill, SafeImage, useServerClock } from "./CampaignHeroCard";
import { HeroWebGLBackdrop } from "./HeroWebGLBackdrop";
import { LuckyDrawWheel } from "./LuckyDrawWheel";
import {
  buildIdentifiedWinner,
  WinnerIdentifiedModal,
  type IdentifiedWinnerInfo,
} from "./WinnerIdentifiedModal";
import "./campaignCustomer.css";

type DrawWinnerGroup = {
  drawId: number;
  sequenceNumber: number;
  businessDate?: string | null;
  scheduledDrawAt?: string | null;
  winners: PublishedWinner[];
};

const fmtDateTime = (iso?: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const formatCountdownStr = (target: string | null | undefined, now: number) => {
  const t = countdownParts(target, now);
  if (!t || t.total <= 0) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.days > 0 ? `${t.days}d ` : ""}${pad(t.hours)}h ${pad(t.minutes)}m ${pad(t.seconds)}s`;
};

const CampaignBoardPage: React.FC = () => {
  const { campaignId } = useParams<{ campaignId?: string }>();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: boardRef,
    offset: ["start start", "end end"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });
  const heroBgParallaxY = useTransform(smoothProgress, [0, 0.35], [0, 26]);
  const { isTestUser, loading: visibilityLoading } = useCampaignVisibility();

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(
    campaignId ? Number(campaignId) : null,
  );
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [selectedDrawId, setSelectedDrawId] = useState<number | null>(null);
  const [drawResults, setDrawResults] = useState<PublicLuckyDrawResults | null>(null);
  const [participants, setParticipants] = useState<PublicParticipant[]>([]);
  const [participantsTotal, setParticipantsTotal] = useState(0);
  const [participantsPage, setParticipantsPage] = useState(0);
  const [participantsLast, setParticipantsLast] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [drawWinnerGroups, setDrawWinnerGroups] = useState<DrawWinnerGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawLoading, setDrawLoading] = useState(false);
  const [spinningLive, setSpinningLive] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(() => isPhysicalGoldUserLoggedIn());
  const [participantSearch, setParticipantSearch] = useState("");
  const [identifiedWinner, setIdentifiedWinner] = useState<IdentifiedWinnerInfo | null>(null);
  const hydratedDrawRef = useRef<string | null>(null);
  const seenWinnerSigsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const syncAuth = () => setIsLoggedIn(isPhysicalGoldUserLoggedIn());
    window.addEventListener("userLoggedIn", syncAuth);
    window.addEventListener("userLoggedOut", syncAuth);
    return () => {
      window.removeEventListener("userLoggedIn", syncAuth);
      window.removeEventListener("userLoggedOut", syncAuth);
    };
  }, []);

  // Load campaigns list
  useEffect(() => {
    if (visibilityLoading) return;
    let active = true;
    const includeTest = shouldIncludeTestCampaigns(isTestUser);
    const mode = isTestUser ? "test" : includeTest ? undefined : "live";
    setLoading(true);
    fetchCampaigns(0, 20, undefined, undefined, mode)
      .then((res) => {
        if (!active) return;
        const raw = res?.content ?? [];
        const visible = isTestUser
          ? raw.filter((c) => String(c.campaignMode ?? "").trim().toUpperCase() === "TEST")
          : includeTest
            ? raw
            : raw.filter((c) => !c.campaignMode || String(c.campaignMode).trim().toUpperCase() === "LIVE");
        setCampaigns(visible);
        const paramId = campaignId ? Number(campaignId) : null;
        if (paramId && visible.some((c) => c.campaignId === paramId)) {
          setSelectedCampaignId(paramId);
        } else if (visible.length > 0) {
          const preferred =
            visible.find((c) => {
              const s = campaignCustomerStage(c);
              return s === "ACTIVE" || s === "AWAITING_RESULTS" || s === "UPCOMING";
            }) ?? visible[0];
          setSelectedCampaignId(preferred.campaignId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visibilityLoading, isTestUser, campaignId]);

  // Load campaign detail
  useEffect(() => {
    if (!selectedCampaignId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetchCampaignDetail(selectedCampaignId)
      .then((d) => {
        if (!active) return;
        setDetail(d);
        const schedule = d.luckyDrawSchedule ?? [];
        const initialDraw =
          schedule.find((r) => r.drawId === d.currentDrawId)?.drawId ??
          schedule[0]?.drawId ??
          d.currentDrawId ??
          null;
        setSelectedDrawId(initialDraw);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCampaignId]);

  // Load draw-wise winners across schedule (only when logged in)
  useEffect(() => {
    if (!isLoggedIn || !detail?.campaignId || !detail.luckyDrawSchedule?.length) {
      setDrawWinnerGroups([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const draws = [...detail.luckyDrawSchedule].sort(
      (a, b) => b.sequenceNumber - a.sequenceNumber,
    );
    Promise.all(
      draws.map((d) =>
        fetchLuckyDrawResults(detail.campaignId, d.drawId, controller.signal)
          .then((res) => ({
            drawId: d.drawId,
            sequenceNumber: d.sequenceNumber,
            businessDate: d.businessDate,
            scheduledDrawAt: d.scheduledDrawAt,
            winners: publishedWinners(res, detail.campaignId, d.drawId).sort(
              (a, b) => a.rank - b.rank,
            ),
          }))
          .catch(() => null),
      ),
    ).then((groups) => {
      if (!active || controller.signal.aborted) return;
      setDrawWinnerGroups(
        groups.filter((g): g is DrawWinnerGroup => Boolean(g && g.winners.length > 0)),
      );
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [detail, isLoggedIn]);

  // Poll selected draw results & participants so result time runs live and spins the wheel when winner arrives
  useEffect(() => {
    if (!selectedCampaignId || !selectedDrawId) return;
    let active = true;
    let timer: number | undefined;
    let spinLockTimer: number | undefined;
    let controller: AbortController | null = null;
    const drawKey = `${selectedCampaignId}:${selectedDrawId}`;
    hydratedDrawRef.current = null;
    setSpinningLive(false);
    setDrawLoading(true);

    const poll = async () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      const loggedIn = isPhysicalGoldUserLoggedIn();
      const [res, pub] = await Promise.all([
        fetchLuckyDrawResults(selectedCampaignId, selectedDrawId, signal).catch(() => null),
        loggedIn
          ? fetchPublicParticipants(selectedCampaignId, selectedDrawId, 0, 20).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!active || signal.aborted) return;

      setDrawLoading(false);
      if (res) {
        setDrawResults(res);
        const list = publishedWinners(res, selectedCampaignId, selectedDrawId).sort(
          (a, b) => a.rank - b.rank,
        );
        const sig = list.map((w) => `${w.rank}:${w.publicWinnerId}`).join("|");
        const isFirstLoad = hydratedDrawRef.current !== drawKey;

        if (isFirstLoad) {
          hydratedDrawRef.current = drawKey;
          for (const w of list) {
            seenWinnerSigsRef.current.add(`${drawKey}:${w.rank}:${w.publicWinnerId}`);
          }
        } else if (sig && list.length > 0) {
          const newlyPublished = list.find(
            (w) => !seenWinnerSigsRef.current.has(`${drawKey}:${w.rank}:${w.publicWinnerId}`),
          );
          if (newlyPublished) {
            for (const w of list) {
              seenWinnerSigsRef.current.add(`${drawKey}:${w.rank}:${w.publicWinnerId}`);
            }
            setSpinningLive(true);
            if (spinLockTimer !== undefined) window.clearTimeout(spinLockTimer);
            spinLockTimer = window.setTimeout(() => {
              if (!active) return;
              setSpinningLive(false);
              setIdentifiedWinner(
                buildIdentifiedWinner(newlyPublished, undefined, detail?.rankRewards ?? []),
              );
              // Refresh campaign detail so the next draw's purchase window opens once winner is announced
              fetchCampaignDetail(selectedCampaignId)
                .then((d) => {
                  if (active && d) setDetail(d);
                })
                .catch(() => {});
            }, 30000);
          }
        }
      }

      if (pub) {
        setParticipants(pub.content ?? []);
        setParticipantsPage(pub.number ?? 0);
        setParticipantsLast(pub.last ?? true);
      }
      const total =
        res?.totalParticipants ??
        pub?.totalElements ??
        res?.totalEligibleEntries ??
        pub?.content?.length ??
        0;
      setParticipantsTotal(total);

      const statusUpper = (res?.luckyDrawStatus ?? "").toUpperCase();
      const terminal =
        Boolean(res) &&
        (statusUpper === "BLOCKED" ||
          statusUpper === "CANCELLED" ||
          (statusUpper === "COMPLETED" && res!.winnersRemaining === 0));
      if (!terminal) {
        const scheduledAt =
          detail?.luckyDrawSchedule?.find((d) => d.drawId === selectedDrawId)?.scheduledDrawAt ||
          detail?.currentScheduledDrawAt;
        const drawAtMs = scheduledAt ? Date.parse(scheduledAt) : NaN;
        const isDrawDue = Number.isFinite(drawAtMs) && Date.now() >= drawAtMs;
        const fast =
          isDrawDue ||
          ["DRAWING", "DRAW_PENDING", "FINALIZING", "FROZEN", "AWAITING_RESULTS"].includes(
            statusUpper,
          );
        const delayMs = fast
          ? 1500
          : Number.isFinite(drawAtMs) && drawAtMs > Date.now()
            ? Math.min(Math.max(250, drawAtMs - Date.now()), 15000)
            : 15000;
        timer = window.setTimeout(() => void poll(), delayMs);
      }
    };

    void poll();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      if (spinLockTimer !== undefined) window.clearTimeout(spinLockTimer);
      controller?.abort();
    };
  }, [selectedCampaignId, selectedDrawId, isLoggedIn, detail?.luckyDrawSchedule, detail?.currentScheduledDrawAt, detail?.rankRewards]);

  const loadMoreParticipants = async () => {
    if (!selectedCampaignId || !selectedDrawId || loadingMore || participantsLast) return;
    setLoadingMore(true);
    try {
      const nextPage = participantsPage + 1;
      const pub = await fetchPublicParticipants(selectedCampaignId, selectedDrawId, nextPage, 20);
      const items = pub?.content ?? [];
      setParticipants((prev) => [
        ...prev,
        ...items.filter((i) => !prev.some((p) => p.publicParticipantId === i.publicParticipantId)),
      ]);
      setParticipantsPage(pub?.number ?? nextPage);
      if (typeof pub?.totalElements === "number") setParticipantsTotal(pub.totalElements);
      setParticipantsLast(pub?.last ?? true);
    } catch {
      // silent fallback
    } finally {
      setLoadingMore(false);
    }
  };

  const now = useServerClock(detail?.serverTime);
  const selectedRow: DrawScheduleItem | undefined = useMemo(
    () => detail?.luckyDrawSchedule?.find((d) => d.drawId === selectedDrawId),
    [detail, selectedDrawId],
  );
  const stage = detail ? selectedDrawStage(detail, selectedRow, now) : "UPCOMING";
  const opensAt = selectedRow?.purchaseOpensAt || detail?.purchaseStartsAt;
  const closesAt = selectedRow?.purchaseClosesAt || detail?.purchaseEndsAt;
  const drawAt = selectedRow?.scheduledDrawAt || detail?.currentScheduledDrawAt;

  const purchaseCountdown = formatCountdownStr(stage === "UPCOMING" ? opensAt : closesAt, now);
  const drawCountdown = formatCountdownStr(drawAt, now);
  const drawAtMs = drawAt ? Date.parse(drawAt) : NaN;
  const msToDraw = Number.isFinite(drawAtMs) ? drawAtMs - now : NaN;
  const isDrawEndingSoon =
    Number.isFinite(msToDraw) && msToDraw > 0 && msToDraw <= 15 * 60 * 1000;
  const isDrawActiveOrCompleted =
    stage === "AWAITING_RESULTS" || stage === "COMPLETED" || (Number.isFinite(msToDraw) && msToDraw <= 0);

  const selectedWinners = useMemo(
    () =>
      detail && selectedDrawId
        ? publishedWinners(drawResults, detail.campaignId, selectedDrawId).sort(
            (a, b) => a.rank - b.rank,
          )
        : [],
    [drawResults, detail, selectedDrawId],
  );

  const rewards = detail?.rankRewards ?? [];
  const hasWinner = selectedWinners.length > 0;
  const displayParticipantCount =
    drawResults?.totalParticipants ??
    drawResults?.totalEligibleEntries ??
    participantsTotal;
  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        (p.maskedName || "").toLowerCase().includes(q) ||
        String(p.publicParticipantId).toLowerCase().includes(q),
    );
  }, [participants, participantSearch]);
  const tapProps = reducedMotion ? {} : { whileTap: { scale: 0.98 } };
  const hoverLiftProps = reducedMotion ? {} : { whileHover: { y: -2 }, whileTap: { scale: 0.985 } };
  const revealProps = (delay = 0) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.36, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div
      ref={boardRef}
      className="og-rewards relative overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 75% 42% at 88% 0%, rgba(202,138,4,0.13), transparent 64%), radial-gradient(ellipse 65% 36% at 12% 100%, rgba(202,138,4,0.10), transparent 64%), #FAFAF9",
      }}
    >
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-[#A16207] via-[#CA8A04] to-[#FDE047]"
          style={{ scaleX: smoothProgress }}
        />
      )}
      <div className="og-container relative z-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <motion.button
            {...hoverLiftProps}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2CFA0] bg-white/90 px-4 py-1.5 text-xs font-semibold text-[#1C1917] shadow-xs backdrop-blur-sm transition duration-200 hover:border-[#CA8A04] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA8A04] cursor-pointer"
            onClick={() => navigate("/physical-gold/campaigns")}
          >
            <ArrowLeft size={14} /> Back to Campaigns
          </motion.button>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              {...tapProps}
              type="button"
              onClick={() => navigate("/physical-gold/campaigns?tab=entries")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2CFA0] bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#44403C] transition hover:border-[#CA8A04] hover:text-[#1C1917] cursor-pointer"
            >
              <Ticket size={13} /> My Participations
            </motion.button>
            <motion.button
              {...tapProps}
              type="button"
              onClick={() => navigate("/physical-gold/campaigns?tab=prizes")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2CFA0] bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#44403C] transition hover:border-[#CA8A04] hover:text-[#1C1917] cursor-pointer"
            >
              <Gift size={13} /> My Prizes
            </motion.button>
          </div>

          {campaigns.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {campaigns.map((c) => (
                <button
                  key={c.campaignId}
                  type="button"
                  onClick={() => setSelectedCampaignId(c.campaignId)}
                  className={`rounded-full border px-3.5 py-1 text-xs font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA8A04] cursor-pointer ${
                    c.campaignId === selectedCampaignId
                      ? "border-[#CA8A04] bg-[#1C1917] text-[#FDE047] shadow-xs"
                      : "border-[#E2CFA0] bg-white/85 text-[#44403C] hover:border-[#CA8A04]"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && !detail ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E2CFA0] bg-white/90 py-14 text-sm font-semibold text-[#44403C] shadow-sm backdrop-blur-md">
            <Loader2 size={18} className="animate-spin text-[#CA8A04]" /> Loading campaign board…
          </div>
        ) : !detail ? (
          <div className="rounded-2xl border border-[#E2CFA0] bg-white/90 py-12 text-center text-sm font-semibold text-[#44403C] shadow-sm backdrop-blur-md">
            No active or scheduled lucky draw campaigns found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Luxury Liquid-Glass Campaign Hero Card with WebGL Silk Backdrop */}
            <motion.section
              {...revealProps(0)}
              className="relative overflow-hidden rounded-3xl border border-[#E2CFA0]/90 bg-gradient-to-br from-white/95 via-[#FFFDF8]/95 to-[#FBF3DF]/90 p-5 shadow-[0_18px_46px_rgba(28,25,23,0.07)] backdrop-blur-md sm:p-6 lg:col-span-12"
            >
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={reducedMotion ? undefined : { y: heroBgParallaxY }}
              >
                <HeroWebGLBackdrop />
              </motion.div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(202,138,4,0.16),transparent_70%)]"
              />
              <div className="relative z-10 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <div className="flex min-w-0 items-start gap-4 lg:col-span-7">
                  {detail.primaryBanner?.imageUrl && (
                    <div className="hidden h-20 w-32 shrink-0 overflow-hidden rounded-2xl border border-[#E2CFA0] bg-[#1C1917] shadow-sm sm:block">
                      <SafeImage
                        src={detail.primaryBanner.imageUrl}
                        alt={detail.name}
                        fallback={<div className="h-full w-full bg-[#26124A]" />}
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StagePill stage={stage} />
                      {detail.sponsorName && (
                        <span className="rounded-full border border-[#E2CFA0] bg-white/90 px-3 py-0.5 text-[11px] font-semibold text-[#57534E]">
                          Sponsored by <strong className="text-[#1C1917]">{detail.sponsorName}</strong>
                        </span>
                      )}
                    </div>
                    <h1 className="mt-2.5 break-words font-serif text-2xl font-bold leading-tight tracking-tight text-[#0C0A09] sm:text-[28px]">
                      {detail.name}
                    </h1>
                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      {stage === "ACTIVE" && (
                        <motion.button
                          {...hoverLiftProps}
                          type="button"
                          onClick={() =>
                            navigate(`/physical-gold/campaigns/${detail.campaignId}?view=details#qualifying-products`)
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5E00] via-[#B47B05] to-[#CA8A04] px-5 py-2 text-xs font-extrabold tracking-wide text-white shadow-[0_6px_18px_rgba(202,138,4,0.28)] transition hover:brightness-105 cursor-pointer"
                        >
                          Shop Eligible Products <ArrowRight size={14} />
                        </motion.button>
                      )}
                      <motion.button
                        {...tapProps}
                        type="button"
                        onClick={() =>
                          navigate(`/physical-gold/campaigns/${detail.campaignId}?view=details`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E2CFA0] bg-white/75 px-3.5 py-2 text-xs font-semibold text-[#57534E] transition hover:border-[#CA8A04] hover:bg-white hover:text-[#0C0A09] cursor-pointer"
                      >
                        Campaign Details <ArrowRight size={12} />
                      </motion.button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 lg:col-span-5 lg:justify-end">
                  {purchaseCountdown && (stage === "ACTIVE" || stage === "UPCOMING") && (
                    <div className="flex items-center gap-3 rounded-2xl border border-[#E2CFA0] bg-white/90 px-4 py-2.5 shadow-xs backdrop-blur-sm">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEF8E6] text-[#A16207]">
                        <Clock size={16} />
                      </span>
                      <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                          {stage === "UPCOMING" ? "Purchase Opens In" : "Purchase Closes In"}
                        </span>
                        <strong className="font-mono text-base font-extrabold leading-tight tabular-nums text-[#0C0A09]">
                          {purchaseCountdown}
                        </strong>
                      </div>
                    </div>
                  )}
                  {drawCountdown && (
                    <div className="flex items-center gap-3 rounded-2xl border border-[#CA8A04] bg-[#1C1917] px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(28,25,23,0.2)]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#CA8A04]/20 text-[#FDE047]">
                        <Trophy size={16} />
                      </span>
                      <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#FDE047]/90">
                          Draw #{selectedRow?.sequenceNumber ?? 1} Starts In
                        </span>
                        <strong className="font-mono text-base font-extrabold leading-tight tabular-nums text-[#FDE047]">
                          {drawCountdown}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="relative z-10 mt-5 grid grid-cols-1 divide-y divide-[#EADBB8] rounded-2xl border border-[#EADBB8]/90 bg-white/80 backdrop-blur-sm md:grid-cols-12 md:divide-x md:divide-y-0">
                <div className="flex items-center gap-3 p-3.5 md:col-span-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF8E6] text-[#A16207]">
                    <Calendar size={15} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                      Purchase Window
                    </span>
                    <p className="truncate text-xs font-semibold leading-relaxed text-[#1C1917]">
                      {fmtDateTime(opensAt)} → {fmtDateTime(closesAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3.5 md:col-span-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF8E6] text-[#A16207]">
                    <Clock size={15} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                      Draw Time (IST)
                    </span>
                    <p className="truncate text-xs font-semibold leading-relaxed text-[#1C1917]">
                      {fmtDateTime(drawAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3.5 md:col-span-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF8E6] text-[#A16207]">
                    <Users size={15} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                      Participants in Draw #{selectedRow?.sequenceNumber ?? 1}
                    </span>
                    <p className="text-xs font-bold leading-relaxed text-[#1C1917]">
                      {displayParticipantCount} Verified {displayParticipantCount === 1 ? "Participant" : "Participants"}
                    </p>
                  </div>
                </div>
              </div>
            </motion.section>

            {/* Draw Selector */}
            {detail.luckyDrawSchedule && detail.luckyDrawSchedule.length > 0 && (
              <motion.section
                {...revealProps(0.06)}
                className="rounded-3xl border border-[#E2CFA0] bg-white/90 p-4 shadow-[0_10px_28px_rgba(28,25,23,0.04)] backdrop-blur-md sm:p-5 lg:col-span-12"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-bold leading-snug tracking-tight text-[#0C0A09]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEF8E6] text-[#CA8A04]">
                      <Trophy size={14} />
                    </span>
                    Draws ({detail.luckyDrawSchedule.length})
                  </h2>
                  <span className="text-xs font-medium text-[#78716C]">
                    Select a draw to view wheel, participants &amp; winners
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  {detail.luckyDrawSchedule.map((row) => {
                    const rowStage = selectedDrawStage(detail, row, now);
                    const isSelected = row.drawId === selectedDrawId;
                    return (
                      <motion.button
                        {...hoverLiftProps}
                        type="button"
                        key={row.drawId}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedDrawId(row.drawId)}
                        className={`relative flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA8A04] cursor-pointer ${
                          isSelected
                            ? "border-[#CA8A04] bg-gradient-to-br from-[#FFFDF7] to-[#FAF1DC] ring-2 ring-[#CA8A04]/30 shadow-sm"
                            : "border-[#EAE0C8] bg-white/80 opacity-85 hover:border-[#CA8A04]/70 hover:opacity-100"
                        }`}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId={reducedMotion ? undefined : "boardActiveDrawDot"}
                            aria-hidden="true"
                            className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-[#CA8A04] shadow-xs"
                          />
                        )}
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#0C0A09]">
                            Draw #{row.sequenceNumber}
                          </span>
                          <StagePill stage={rowStage} />
                        </div>
                        <span className="text-[11px] font-medium text-[#78716C]">
                          {fmtDateTime(row.scheduledDrawAt)}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {/* Main 2-Column Board (7 + 5 within the 12-column grid) */}
            <motion.section
              {...revealProps(0.12)}
              className="rounded-3xl border border-[#E2CFA0] bg-white/95 p-4 shadow-[0_14px_34px_rgba(28,25,23,0.05)] backdrop-blur-md sm:p-6 lg:col-span-7"
            >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2CFA0] bg-[#FEF8E6] text-[#CA8A04]">
                      <Sparkles size={17} />
                    </span>
                    <div>
                      <h2 className="text-lg font-bold leading-snug tracking-tight text-[#0C0A09]">
                        Draw #{selectedRow?.sequenceNumber ?? 1} Wheel &amp; Participants
                      </h2>
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        {spinningLive
                          ? "Result time! Spinning wheel to reveal the official winner…"
                          : hasWinner
                            ? "Draw completed — winning slice locked on the wheel."
                            : stage === "AWAITING_RESULTS"
                              ? "Result time — waiting for official draw result (auto-refreshing)…"
                              : stage === "UPCOMING"
                                ? "Purchase window has not opened yet."
                                : "Live participant preview on the wheel (wheel does not spin until result time)."}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CA8A04]/50 bg-[#FEF8E6] px-3.5 py-1 text-xs font-extrabold text-[#78350F]">
                    <Users size={13} /> {displayParticipantCount} Participating
                  </span>
                </div>

                <div className="relative flex min-h-[410px] flex-col items-center justify-between overflow-hidden rounded-2xl border border-[#CA8A04]/55 bg-gradient-to-br from-[#141210] via-[#1C1917] to-[#12100E] p-4 text-white shadow-[inset_0_0_80px_rgba(202,138,4,0.14)] sm:p-5">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(202,138,4,0.20),transparent_64%)]"
                  />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 320"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
                  >
                    <path
                      d="M-40,210 C180,120 340,270 540,160 C670,90 760,150 840,110"
                      fill="none"
                      stroke="url(#ogBoardSilk)"
                      strokeWidth="36"
                    />
                    <path
                      d="M-20,260 C210,170 390,295 610,190 C720,135 790,175 850,145"
                      fill="none"
                      stroke="url(#ogBoardSilk)"
                      strokeWidth="16"
                      opacity="0.65"
                    />
                    <defs>
                      <linearGradient id="ogBoardSilk" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#ca8a04" stopOpacity="0.1" />
                        <stop offset="50%" stopColor="#eab308" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#fde047" stopOpacity="0.35" />
                      </linearGradient>
                    </defs>
                  </svg>

                  {stage !== "UPCOMING" && (
                    <div className="relative z-10 mb-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs backdrop-blur-md">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#FDE047]">
                        <Clock size={13} />
                        {spinningLive
                          ? "Result Time · Drawing Winner"
                          : stage === "AWAITING_RESULTS"
                            ? "Result Time · Awaiting Official Draw"
                            : stage === "COMPLETED"
                              ? "Draw Completed"
                              : `Draw #${selectedRow?.sequenceNumber ?? 1} Progress`}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-white/95">
                        {drawCountdown
                          ? `Starts In ${drawCountdown}`
                          : fmtDateTime(drawAt)}
                      </span>
                    </div>
                  )}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${selectedDrawId ?? "none"}-${stage === "UPCOMING" ? "up" : "wheel"}`}
                      className="relative z-10 flex w-full flex-col items-center"
                      initial={reducedMotion ? false : { opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
                      transition={{ duration: reducedMotion ? 0 : 0.22 }}
                    >
                    {stage === "UPCOMING" ? (
                      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#FDE047]">
                          <Clock size={26} />
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE047]">
                          Coming Soon
                        </span>
                        <h3 className="text-lg font-extrabold text-white">
                          Draw #{selectedRow?.sequenceNumber ?? 1} Is Going to Start Soon
                        </h3>
                        <p className="max-w-sm text-xs text-white/80">
                          Purchase window opens on <strong className="text-[#FDE047]">{fmtDateTime(opensAt)}</strong>.
                        </p>
                        <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                          {purchaseCountdown && (
                            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-center backdrop-blur-sm">
                              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#FDE047]/80">
                                Purchase Starts In
                              </span>
                              <strong className="font-mono text-base font-extrabold tabular-nums text-[#FDE047]">
                                {purchaseCountdown}
                              </strong>
                            </div>
                          )}
                          {drawCountdown && (
                            <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 py-2 text-center backdrop-blur-sm">
                              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#FDE047]/80">
                                Draw Starts In
                              </span>
                              <strong className="font-mono text-base font-extrabold tabular-nums text-[#FDE047]">
                                {drawCountdown}
                              </strong>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : !isLoggedIn ? (
                      <div
                        className={`flex flex-col items-center justify-center gap-3 rounded-2xl p-6 py-9 text-center transition ${
                          isDrawEndingSoon || isDrawActiveOrCompleted
                            ? "border border-[#FDE047]/80 bg-[#CA8A04]/15 shadow-[0_0_32px_rgba(202,138,4,0.28)]"
                            : ""
                        }`}
                      >
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#CA8A04]/70 bg-[#CA8A04]/20 text-[#FDE047]">
                          {isDrawEndingSoon || isDrawActiveOrCompleted ? (
                            <Trophy size={26} />
                          ) : (
                            <Users size={26} />
                          )}
                        </div>
                        {(isDrawEndingSoon || isDrawActiveOrCompleted) && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/70 bg-[#1C1917] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE047]">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-[#FDE047]" />
                            {stage === "COMPLETED"
                              ? `Draw #${selectedRow?.sequenceNumber ?? 1} Completed`
                              : isDrawEndingSoon
                                ? `Draw #${selectedRow?.sequenceNumber ?? 1} Starting Soon · ${drawCountdown ?? ""}`
                                : `Draw #${selectedRow?.sequenceNumber ?? 1} Happening Now`}
                          </span>
                        )}
                        <h3 className="text-base font-extrabold text-white">
                          {stage === "COMPLETED"
                            ? "Winner Announced — Sign In to See Who Won!"
                            : isDrawEndingSoon || isDrawActiveOrCompleted
                              ? "Draw Is About to Happen — Sign In to Watch & See the Winner!"
                              : "Sign In to View Draw Wheel & Participants"}
                        </h3>
                        <p className="max-w-sm text-xs text-white/85">
                          {displayParticipantCount > 0
                            ? `${displayParticipantCount} verified ${displayParticipantCount === 1 ? "participant is" : "participants are"} in Draw #${selectedRow?.sequenceNumber ?? 1}. Sign in to view the wheel, participants, and official winner.`
                            : "Sign in to view the live draw wheel, verified participants, and official winner."}
                        </p>
                        <motion.button
                          {...hoverLiftProps}
                          type="button"
                          className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#A16207] to-[#CA8A04] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-110 cursor-pointer"
                          onClick={() => navigate("/login", { state: { from: window.location.pathname } })}
                        >
                          {stage === "COMPLETED" ? "Sign In to See Winner" : "Sign In & Watch Winner"} <ArrowRight size={14} />
                        </motion.button>
                      </div>
                    ) : drawLoading ? (
                      <div className="flex h-64 items-center gap-2 text-sm text-[#FDE047]">
                        <Loader2 size={18} className="animate-spin" /> Loading draw wheel…
                      </div>
                    ) : (
                      <LuckyDrawWheel
                        participants={participants}
                        winner={hasWinner ? selectedWinners[0] : undefined}
                        locked={hasWinner && !spinningLive}
                        reduced={!spinningLive}
                        spinDurationSec={30}
                        previewOnly={!hasWinner}
                      />
                    )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Participants List */}
                <div className="mt-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold leading-snug text-[#0C0A09]">
                      <Users size={15} className="text-[#CA8A04]" />
                      Verified Participants ({displayParticipantCount})
                    </h3>
                    {isLoggedIn && participants.length > 4 && (
                      <label className="flex items-center gap-1.5 rounded-full border border-[#E2CFA0] bg-[#FFFDF9] px-3 py-1 text-xs text-[#1C1917] focus-within:border-[#CA8A04]">
                        <Search size={12} className="shrink-0 text-[#A16207]" />
                        <input
                          type="text"
                          value={participantSearch}
                          onChange={(e) => setParticipantSearch(e.target.value)}
                          placeholder="Search participant…"
                          aria-label="Search participants"
                          className="w-36 bg-transparent outline-none placeholder:text-[#78716C]"
                        />
                      </label>
                    )}
                  </div>

                  {!isLoggedIn ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2CFA0] bg-[#FFFDF7] p-4">
                      <p className="text-xs font-semibold text-[#57534E]">
                        Sign in to view the individual masked participants on this draw.
                      </p>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#CA8A04] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#A16207] cursor-pointer"
                        onClick={() => navigate("/login", { state: { from: window.location.pathname } })}
                      >
                        Sign In <ArrowRight size={13} />
                      </button>
                    </div>
                  ) : participants.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2CFA0] bg-[#FFFDF7] p-4 text-center text-xs font-semibold text-[#57534E]">
                      No verified participants in Draw #{selectedRow?.sequenceNumber ?? 1} yet.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {filteredParticipants.map((p, idx) => {
                          const initials =
                            (p.maskedName || "P")
                              .split(/\s+/)
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((s) => s[0])
                              .join("")
                              .toUpperCase() || "P";
                          const isWin =
                            hasWinner &&
                            String(p.participationStatus || "").toUpperCase() === "WINNER";
                          return (
                            <motion.div
                              key={p.publicParticipantId}
                              {...revealProps(Math.min(idx * 0.025, 0.25))}
                              className={`flex items-center gap-3 rounded-2xl border p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-xs ${
                                isWin
                                  ? "border-[#CA8A04] bg-[#FEF8E6]"
                                  : "border-[#EAE0C8] bg-[#FFFDF9] hover:border-[#CA8A04]/70"
                              }`}
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-extrabold text-[#FDE047]">
                                {initials}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[#0C0A09]">
                                  {p.maskedName}
                                </p>
                                <p className="text-[11px] text-[#78716C]">
                                  Entry #{p.publicParticipantId}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                  isWin
                                    ? "bg-[#CA8A04] text-white"
                                    : "border border-[#E2CFA0] bg-[#FEF8E6] text-[#854D0E]"
                                }`}
                              >
                                {isWin ? "WINNER" : p.participationStatus || "QUALIFIED"}
                              </span>
                            </motion.div>
                          );
                        })}
                      </div>
                      {!participantsLast && participants.length < participantsTotal && (
                        <div className="mt-3.5 flex justify-center">
                          <button
                            type="button"
                            disabled={loadingMore}
                            onClick={() => void loadMoreParticipants()}
                            className="rounded-full border border-[#CA8A04] bg-white px-4 py-1.5 text-xs font-bold text-[#78350F] transition hover:bg-[#FEF8E6] disabled:opacity-50 cursor-pointer"
                          >
                            {loadingMore ? "Loading…" : "Load More Participants"}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.section>

              {/* Draw-Wise Winners & Draw Prizes */}
              <div className="flex flex-col gap-5 lg:col-span-5">
                <motion.section
                  {...revealProps(0.16)}
                  className="relative overflow-hidden rounded-3xl border border-[#E2CFA0] bg-gradient-to-b from-white/95 via-[#FFFDF9]/95 to-[#FAF2DE]/90 p-4 shadow-[0_14px_34px_rgba(28,25,23,0.05)] backdrop-blur-md sm:p-6"
                >
                  <h2 className="mb-4 flex items-center gap-2 text-lg font-bold leading-snug tracking-tight text-[#0C0A09]">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FEF8E6] text-[#CA8A04]">
                      <Trophy size={15} />
                    </span>
                    Draw-Wise Winners
                  </h2>

                  {!isLoggedIn ? (
                    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E2CFA0] bg-white p-6 text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FEF8E6] text-[#CA8A04]">
                        <Trophy size={20} />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#0C0A09]">
                          Sign in to view Draw-Wise Winners
                        </p>
                        <p className="mt-1 text-xs text-[#57534E]">
                          Official winners and prize details are available after signing in.
                        </p>
                      </div>
                      <motion.button
                        {...hoverLiftProps}
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#CA8A04] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#A16207] cursor-pointer"
                        onClick={() => navigate("/login", { state: { from: window.location.pathname } })}
                      >
                        Sign In <ArrowRight size={13} />
                      </motion.button>
                    </div>
                  ) : drawWinnerGroups.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2CFA0] bg-white p-5 text-center text-xs font-semibold text-[#57534E]">
                      No winners announced yet for this campaign. Winners will appear here draw-wise as each draw completes.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {drawWinnerGroups.map((group) => (
                        <div
                          key={group.drawId}
                          className={`rounded-2xl border p-3.5 transition duration-200 ${
                            group.drawId === selectedDrawId
                              ? "border-[#CA8A04] bg-white ring-2 ring-[#CA8A04]/25 shadow-sm"
                              : "border-[#EADBB8] bg-white/80 opacity-90 hover:border-[#CA8A04]/70 hover:opacity-100"
                          }`}
                        >
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1917] px-2.5 py-0.5 text-[11px] font-extrabold text-[#FDE047]">
                              Draw #{group.sequenceNumber}
                            </span>
                            <span className="text-[11px] font-semibold text-[#78716C]">
                              {group.businessDate || fmtDateTime(group.scheduledDrawAt)}
                            </span>
                          </div>

                          <div className="flex flex-col gap-2">
                            {group.winners.map((w) => {
                              const maskedEmail = formatMaskedEmail(w.email);
                              const maskedMobile = formatMaskedMobile(w.mobileNumber);
                              return (
                                <motion.button
                                  {...hoverLiftProps}
                                  key={`${group.drawId}:${w.rank}:${w.publicWinnerId}`}
                                  type="button"
                                  onClick={() =>
                                    setIdentifiedWinner(buildIdentifiedWinner(w, undefined, rewards))
                                  }
                                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-[#EADBB8] bg-[#FFFDF8] p-3 text-left transition duration-200 hover:border-[#CA8A04] hover:bg-white hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA8A04] cursor-pointer"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-[11px] font-extrabold text-[#1C1917] shadow-xs">
                                        {w.rank}
                                      </span>
                                      <strong className="truncate text-sm font-bold text-[#0C0A09]">
                                        {winnerDisplayName(w)}
                                      </strong>
                                    </div>
                                    <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#78350F]">
                                      <Gift size={12} className="shrink-0 text-[#CA8A04]" />
                                      <span className="truncate">{w.rewardProductName}</span>
                                    </p>
                                    {(maskedEmail || maskedMobile) && (
                                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#78716C]">
                                        {maskedEmail && (
                                          <span className="inline-flex items-center gap-1">
                                            <Mail size={10} /> {maskedEmail}
                                          </span>
                                        )}
                                        {maskedMobile && (
                                          <span className="inline-flex items-center gap-1">
                                            <Phone size={10} /> {maskedMobile}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E2CFA0] bg-white text-[#A16207] transition duration-200 group-hover:translate-x-0.5 group-hover:border-[#CA8A04] group-hover:bg-[#CA8A04] group-hover:text-white">
                                    <ArrowRight size={13} />
                                  </span>
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.section>

                {rewards.length > 0 && (
                  <motion.section
                    {...revealProps(0.22)}
                    className="rounded-3xl border border-[#E2CFA0] bg-white/95 p-4 shadow-[0_14px_34px_rgba(28,25,23,0.05)] backdrop-blur-md sm:p-6"
                  >
                    <h2 className="mb-3.5 flex items-center gap-2 text-sm font-bold leading-snug text-[#0C0A09]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEF8E6] text-[#CA8A04]">
                        <Gift size={14} />
                      </span>
                      Draw Prizes ({rewards.length})
                    </h2>
                    <div className="flex flex-col gap-2.5">
                      {rewards.map((r) => {
                        const imgUrl = r.productImages?.[0]?.url || r.imageUrls?.[0] || null;
                        const prizeName = r.productName || r.productNameSnapshot || "Lucky Draw Prize";
                        return (
                          <div
                            key={r.rewardId ?? r.rank}
                            className="flex items-center gap-3 rounded-2xl border border-[#EADBB8] bg-[#FFFDF8] p-3"
                          >
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E2CFA0] bg-white p-1">
                              <SafeImage
                                src={imgUrl}
                                alt={prizeName}
                                fallback={
                                  <div className="flex h-full w-full items-center justify-center rounded bg-[#FEF8E6] text-[#CA8A04]">
                                    <Gift size={18} />
                                  </div>
                                }
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="inline-block rounded-full bg-[#1C1917] px-2 py-0.5 text-[10px] font-extrabold text-[#FDE047]">
                                Rank #{r.rank}
                              </span>
                              <p className="mt-0.5 truncate text-xs font-bold text-[#0C0A09]">
                                {prizeName}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.section>
                )}
              </div>
          </div>
        )}
      </div>

      {identifiedWinner && (
        <WinnerIdentifiedModal
          winner={identifiedWinner}
          onClose={() => setIdentifiedWinner(null)}
        />
      )}
    </div>
  );
};

export default CampaignBoardPage;
