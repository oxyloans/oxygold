import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Gift,
  HelpCircle,
  Mail,
  Phone,
  Search,
  Ticket,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  fetchCampaignDetail,
  fetchCampaigns,
  fetchLuckyDrawResults,
  fetchMyPrizes,
  fetchPublicParticipants,
  type CampaignDetail,
  type CampaignSummary,
  type MyPrize,
  type PublicLuckyDrawResults,
  type PublicParticipant,
  type PublishedWinner,
  type RankReward,
} from "./physicalGoldService";
import { isPhysicalGoldUserLoggedIn } from "./CartContext";
import { shouldIncludeTestCampaigns } from "../Config";
import { watchCampaignAvailability } from "./campaignAvailability";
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
import { CampaignHeroCard, SafeImage, useServerClock } from "./CampaignHeroCard";
import {
  buildIdentifiedWinner,
  LiveDrawRevealModal,
  WinnerIdentifiedModal,
  type IdentifiedWinnerInfo,
} from "./WinnerIdentifiedModal";
import HowToParticipateModal from "./HowToParticipateModal";
import "./campaignCustomer.css";

type HubTab = "upcoming" | "live" | "active" |  "winners";

type DrawWinnerGroup = {
  drawId: number;
  sequenceNumber: number;
  businessDate?: string | null;
  scheduledDrawAt?: string | null;
  winners: PublishedWinner[];
};

const TAB_LABELS: Record<HubTab, string> = {
  upcoming: "Upcoming",
  live: "Live Draw",
  active: "Active",
  winners: "Winners",
};

function classifyCampaign(c: CampaignSummary): HubTab {
  const stage = campaignCustomerStage(c);
  const drawStatus = ((c as { currentDrawStatus?: string | null }).currentDrawStatus || "").toUpperCase();
  if (drawStatus === "DRAWING" || drawStatus === "DRAW_PENDING" || stage === "AWAITING_RESULTS") {
    return "live";
  }
  if (stage === "ACTIVE" || c.participationAvailability === "OPEN") {
    return "active";
  }
  if (stage === "UPCOMING") {
    return "upcoming";
  }
  return "winners";
}

function getRewardThumb(r: RankReward): string | null {
  const anyR = r as unknown as Record<string, unknown>;
  const firstProductImg =
    Array.isArray(r.productImages) && r.productImages[0]?.url
      ? r.productImages[0].url
      : null;
  const candidates = [
    firstProductImg,
    anyR.primaryImageUrl,
    anyR.imageUrl,
    anyR.productImageUrl,
    anyR.thumbnailUrl,
    Array.isArray(anyR.imageUrls) ? anyR.imageUrls[0] : null,
    Array.isArray(anyR.images) ? anyR.images[0] : null,
  ];
  const hit = candidates.find((v) => typeof v === "string" && v.trim());
  return typeof hit === "string" ? hit : null;
}

function getRewardMetaParts(r: RankReward): string[] {
  const parts: string[] = [];
  const metal = r.metal || r.metalCode;
  const purity = r.purity || r.purityCode;
  const rawWeight = r.weightGrams ?? r.unitWeightGrams ?? r.totalWeightGrams;
  const weight = Number(rawWeight);
  if (metal) parts.push(String(metal));
  if (purity) parts.push(String(purity));
  if (rawWeight !== undefined && rawWeight !== null && Number.isFinite(weight) && weight > 0) {
    parts.push(`${weight}g`);
  }
  if (r.quantity != null && Number(r.quantity) > 0) {
    parts.push(`Qty ${r.quantity}`);
  }
  return parts;
}

function rankTierClass(rank: number): string {
  if (rank === 1) return "is-gold";
  if (rank === 2) return "is-silver";
  if (rank === 3) return "is-bronze";
  return "";
}

export const CampaignDashboardHero: React.FC<{
  onHasLiveCampaign?: (hasLive: boolean) => void;
  onlyRunning?: boolean;
}> = ({ onHasLiveCampaign, onlyRunning = false }) => {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const { isTestUser, loading: visibilityLoading } = useCampaignVisibility();
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [activeTab, setActiveTab] = useState<HubTab | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [results, setResults] = useState<PublicLuckyDrawResults | null>(null);
  const [pastDrawGroups, setPastDrawGroups] = useState<DrawWinnerGroup[]>([]);
  const [selectedWinnerDrawId, setSelectedWinnerDrawId] = useState<number | null>(null);
  const [participants, setParticipants] = useState<PublicParticipant[]>([]);
  const [participantsTotal, setParticipantsTotal] = useState(0);
  const [participantsPage, setParticipantsPage] = useState(0);
  const [participantsLast, setParticipantsLast] = useState(true);
  const [loadingMoreParticipants, setLoadingMoreParticipants] = useState(false);
  const [participantSearch, setParticipantSearch] = useState("");
  const [myPrizes, setMyPrizes] = useState<MyPrize[]>([]);
  const [rankSearch, setRankSearch] = useState("");
  const [openDrawer, setOpenDrawer] = useState<"none" | "prizes" | "winners" | "participants">("none");
  const [showHowToModal, setShowHowToModal] = useState(false);
  const [pendingTargetUrl, setPendingTargetUrl] = useState<string | null>(null);
  const [heroInView, setHeroInView] = useState(true);
  const [heroPaused, setHeroPaused] = useState(false);
  const [miniTickerDismissed, setMiniTickerDismissed] = useState(false);
  const [winnersPaused, setWinnersPaused] = useState(false);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [inlineWinnerIdx, setInlineWinnerIdx] = useState(0);
  const [modalWinnerInfo, setModalWinnerInfo] = useState<IdentifiedWinnerInfo | null>(null);
  const [liveModalState, setLiveModalState] = useState<{
    open: boolean;
    winner?: PublishedWinner;
    countdownSec: number;
  }>({ open: false, countdownSec: 12 });

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const winnersScrollRef = useRef<HTMLDivElement | null>(null);
  const seenWinnerSigsRef = useRef<Set<string>>(new Set());
  const hydratedDrawRef = useRef<string | null>(null);
  const autoOpenedDrawWindowRef = useRef<string | null>(null);

  // Load logged-in user's own prizes and refresh on login/logout
  useEffect(() => {
    let active = true;
    const syncPrizes = () => {
      if (!isPhysicalGoldUserLoggedIn()) {
        if (active) setMyPrizes([]);
        return;
      }
      fetchMyPrizes(0, 20)
        .then((res) => {
          if (active && Array.isArray(res?.content)) setMyPrizes(res.content);
        })
        .catch(() => {
          // silent fallback if session expired or guest
        });
    };
    const handleAuthReset = () => {
      setCampaigns([]);
      setDetail(null);
      setResults(null);
      setPastDrawGroups([]);
      setSelectedWinnerDrawId(null);
      setParticipants([]);
      setParticipantsTotal(0);
      setParticipantsPage(0);
      setParticipantsLast(true);
      setMyPrizes([]);
      hydratedDrawRef.current = null;
      syncPrizes();
    };
    syncPrizes();
    window.addEventListener("userLoggedIn", handleAuthReset);
    window.addEventListener("userLoggedOut", handleAuthReset);
    return () => {
      active = false;
      window.removeEventListener("userLoggedIn", handleAuthReset);
      window.removeEventListener("userLoggedOut", handleAuthReset);
    };
  }, []);

  // Load campaigns list on storefront mount and whenever user type changes
  useEffect(() => {
    if (visibilityLoading) return;
    let active = true;
    const includeTestCampaigns = shouldIncludeTestCampaigns(isTestUser);
    const requestedMode = isTestUser ? "test" : includeTestCampaigns ? undefined : "live";
    setCampaigns([]);
    fetchCampaigns(0, 20, undefined, undefined, requestedMode)
      .then((res) => {
        if (!active) return;
        const rawList = res?.content || [];
        const visibleList = isTestUser
          ? rawList.filter(
              (c) => String(c.campaignMode ?? "").trim().toUpperCase() === "TEST",
            )
          : includeTestCampaigns
            ? rawList
            : rawList.filter(
                (c) => !c.campaignMode || String(c.campaignMode).trim().toUpperCase() === "LIVE",
              );
        const list = onlyRunning
          ? visibleList.filter((c) => {
              const t = classifyCampaign(c);
              return t === "upcoming" || t === "live" || t === "active";
            })
          : visibleList;
        setCampaigns(list);
        const hasLive = list.some((c) => {
          const t = classifyCampaign(c);
          return t === "upcoming" || t === "live" || t === "active";
        });
        onHasLiveCampaign?.(hasLive);
      })
      .catch(() => {
        if (active) onHasLiveCampaign?.(false);
      });
    return () => {
      active = false;
    };
  }, [onHasLiveCampaign, isTestUser, visibilityLoading, onlyRunning]);

  const grouped = useMemo(() => {
    const map: Record<HubTab, CampaignSummary[]> = {
      live: [],
      active: [],
      upcoming: [],
      winners: [],
    };
    for (const c of campaigns) {
      map[classifyCampaign(c)].push(c);
    }
    return map;
  }, [campaigns]);

  const availableTabs = useMemo(
    () => (["upcoming", "active", "live", "winners"] as HubTab[]).filter((t) => grouped[t].length > 0),
    [grouped],
  );

  // Show upcoming campaigns first when available, then active, live, and winners.
  useEffect(() => {
    if (availableTabs.length === 0) return;
    if (!activeTab || !availableTabs.includes(activeTab)) {
      setActiveTab(availableTabs[0]);
      setSelectedIndex(0);
    }
  }, [availableTabs, activeTab]);

  const currentList = activeTab ? grouped[activeTab] : [];
  const safeIndex = currentList.length > 0 ? selectedIndex % currentList.length : 0;
  const activeSummary = currentList[safeIndex] ?? null;
  const activeCampaignId = activeSummary?.campaignId ?? null;

  // Observe whether hero is scrolled out of view to show the floating corner mini-ticker
  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setHeroInView(entries[0].isIntersecting);
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [activeCampaignId]);

  // Watch selected campaign detail & server clock
  useEffect(() => {
    setDetail(null);
    setResults(null);
    setPastDrawGroups([]);
    setSelectedWinnerDrawId(null);
    setParticipants([]);
    setParticipantsTotal(0);
    setParticipantsPage(0);
    setParticipantsLast(true);
    setParticipantSearch("");
    setRankSearch("");
    setSpotlightIndex(0);
    setOpenDrawer("none");
    hydratedDrawRef.current = null;
    if (!activeCampaignId) return;

    let active = true;
    const watcher = watchCampaignAvailability(activeCampaignId, fetchCampaignDetail, (d) => {
      if (active && d) setDetail(d);
    });
    const refresh = () => {
      void watcher.refresh();
    };
    const visible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      watcher.stop();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [activeCampaignId]);

  const currentDraw = useMemo(() => {
    if (!detail) return undefined;
    const schedule = detail.luckyDrawSchedule ?? [];
    const backendCurrent =
      schedule.find((d) => d.drawId === detail.currentDrawId) ?? schedule[0];
    if (!backendCurrent) return undefined;
    const nowRefMs = detail.serverTime ? Date.parse(detail.serverTime) : Date.now();
    const pendingPrior = schedule
      .filter((d) => {
        if (d.drawId === backendCurrent.drawId) return false;
        const st = String(d.drawStatus ?? "").toUpperCase();
        const ph = String(d.drawPhase ?? "").toUpperCase();
        const terminal =
          st === "COMPLETED" ||
          st === "CANCELLED" ||
          st === "BLOCKED" ||
          ph === "COMPLETED" ||
          ph === "RESULTS_PUBLISHED";
        if (terminal) return false;
        const closesMs = Date.parse(d.purchaseClosesAt);
        const isBefore =
          d.sequenceNumber < backendCurrent.sequenceNumber ||
          (Number.isFinite(closesMs) && closesMs <= Date.parse(backendCurrent.purchaseOpensAt));
        return isBefore && Number.isFinite(closesMs) && closesMs <= nowRefMs;
      })
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber)[0];
    return pendingPrior ?? backendCurrent;
  }, [detail]);
  const currentDrawId =
    currentDraw?.drawId ??
    detail?.currentDrawId ??
    (activeSummary as { currentDrawId?: number | null; luckyDrawId?: number | null } | null)?.currentDrawId ??
    (activeSummary as { currentDrawId?: number | null; luckyDrawId?: number | null } | null)?.luckyDrawId ??
    null;

  // Poll draw results & participants; auto-open 12s->2s->Wheel modal ONLY when a brand-new live winner arrives
  useEffect(() => {
    if (!activeCampaignId || !currentDrawId) return;
    let active = true;
    let timer: number | undefined;
    let controller: AbortController | null = null;
    const drawKey = `${activeCampaignId}:${currentDrawId}`;

    const poll = async () => {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      const loggedIn = isPhysicalGoldUserLoggedIn();
      const [res, pub] = await Promise.all([
        fetchLuckyDrawResults(activeCampaignId, currentDrawId, signal).catch(() => null),
        loggedIn
          ? fetchPublicParticipants(activeCampaignId, currentDrawId, 0, 20).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!active || signal.aborted) return;

      if (res && res.campaignId === activeCampaignId && res.luckyDrawId === currentDrawId) {
        setResults(res);
        const list = publishedWinners(res, activeCampaignId, currentDrawId);
        const sig = list.map((w) => `${w.rank}:${w.publicWinnerId}`).join("|");
        const isFirstLoad = hydratedDrawRef.current !== drawKey;

        if (isFirstLoad) {
          hydratedDrawRef.current = drawKey;
          // Seed existing historical winners so opening the storefront never replays old draws
          for (const w of list) {
            seenWinnerSigsRef.current.add(`${drawKey}:${w.rank}:${w.publicWinnerId}`);
          }
        } else if (sig && list.length > 0) {
          // Find newly published rank winner (works for staggered 1..N rank announcements!)
          const newlyPublished = list.find(
            (w) => !seenWinnerSigsRef.current.has(`${drawKey}:${w.rank}:${w.publicWinnerId}`),
          );
          if (newlyPublished) {
            for (const w of list) {
              seenWinnerSigsRef.current.add(`${drawKey}:${w.rank}:${w.publicWinnerId}`);
            }
            if (isPhysicalGoldUserLoggedIn()) {
              fetchMyPrizes(0, 20)
                .then((pRes) => {
                  if (active && Array.isArray(pRes?.content)) setMyPrizes(pRes.content);
                })
                .catch(() => {});
              setLiveModalState({
                open: true,
                winner: newlyPublished,
                countdownSec: 12,
              });
            }
          }
        }
      }

      if (pub) {
        setParticipants(pub.content ?? []);
        setParticipantsPage(pub.number ?? 0);
        setParticipantsLast(pub.last ?? true);
      }
      if (res && typeof res.totalParticipants === "number") {
        setParticipantsTotal(res.totalParticipants);
      } else if (pub) {
        setParticipantsTotal(
          pub.totalElements ?? (pub.content?.length ?? 0),
        );
      } else if (res && typeof res.totalEligibleEntries === "number") {
        setParticipantsTotal(res.totalEligibleEntries);
      }

      const statusUpper = (res?.luckyDrawStatus ?? "").toUpperCase();
      const terminal =
        Boolean(res) &&
        (statusUpper === "BLOCKED" ||
          statusUpper === "CANCELLED" ||
          (statusUpper === "COMPLETED" && res!.winnersRemaining === 0));
      if (!terminal) {
        const statusNow = (res?.luckyDrawStatus || currentDraw?.drawStatus || "").toUpperCase();
        const scheduledAt = currentDraw?.scheduledDrawAt || detail?.currentScheduledDrawAt;
        const drawAtMs = scheduledAt ? Date.parse(scheduledAt) : NaN;
        const isDrawDue = Number.isFinite(drawAtMs) && Date.now() >= drawAtMs;
        const fast =
          activeTab === "live" ||
          isDrawDue ||
          ["DRAWING", "DRAW_PENDING", "FINALIZING", "FROZEN", "AWAITING_RESULTS"].includes(statusNow);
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
      controller?.abort();
    };
  }, [activeCampaignId, currentDrawId, activeTab, currentDraw?.drawStatus, currentDraw?.scheduledDrawAt, detail?.currentScheduledDrawAt]);

  // Also fetch published winners draw-wise from completed/past draws in multi-draw (e.g. daily) campaigns
  useEffect(() => {
    if (!activeCampaignId || !detail?.luckyDrawSchedule?.length) {
      setPastDrawGroups([]);
      return;
    }
    const nowMs = Date.now();
    const completedDraws = detail.luckyDrawSchedule
      .filter((d) => {
        if (d.drawId === currentDrawId) return false;
        const st = String(d.drawStatus ?? "").toUpperCase();
        const ph = String(d.drawPhase ?? "").toUpperCase();
        const drawMs = d.scheduledDrawAt ? Date.parse(d.scheduledDrawAt) : NaN;
        return (
          st === "COMPLETED" ||
          ph === "COMPLETED" ||
          ph === "RESULTS_PUBLISHED" ||
          (Number.isFinite(drawMs) && drawMs < nowMs)
        );
      })
      .sort((a, b) => {
        const aMs = a.scheduledDrawAt ? Date.parse(a.scheduledDrawAt) : 0;
        const bMs = b.scheduledDrawAt ? Date.parse(b.scheduledDrawAt) : 0;
        return bMs - aMs || (b.sequenceNumber ?? 0) - (a.sequenceNumber ?? 0);
      })
      .slice(0, 10);

    if (completedDraws.length === 0) {
      setPastDrawGroups([]);
      return;
    }

    let active = true;
    const controller = new AbortController();
    Promise.all(
      completedDraws.map((d) =>
        fetchLuckyDrawResults(activeCampaignId, d.drawId, controller.signal)
          .then((res) => ({
            drawId: d.drawId,
            sequenceNumber: d.sequenceNumber,
            businessDate: d.businessDate,
            scheduledDrawAt: d.scheduledDrawAt,
            winners: publishedWinners(res, activeCampaignId, d.drawId).sort((a, b) => a.rank - b.rank),
          }))
          .catch(() => null),
      ),
    ).then((groups) => {
      if (!active || controller.signal.aborted) return;
      setPastDrawGroups(
        groups.filter((g): g is DrawWinnerGroup => Boolean(g && g.winners.length > 0)),
      );
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [activeCampaignId, currentDrawId, detail?.luckyDrawSchedule]);

  const activeSubject = detail ?? activeSummary;
  const now = useServerClock(activeSubject?.serverTime);

  const currentDrawWinners = activeCampaignId
    ? publishedWinners(results, activeCampaignId, currentDrawId).sort((a, b) => a.rank - b.rank)
    : [];
  const drawWinnerGroups = useMemo<DrawWinnerGroup[]>(() => {
    const groups: DrawWinnerGroup[] = [];
    if (currentDrawId && currentDrawWinners.length > 0) {
      groups.push({
        drawId: currentDrawId,
        sequenceNumber: currentDraw?.sequenceNumber ?? 1,
        businessDate: currentDraw?.businessDate ?? detail?.currentDrawBusinessDate,
        scheduledDrawAt: currentDraw?.scheduledDrawAt ?? detail?.currentScheduledDrawAt,
        winners: currentDrawWinners,
      });
    }
    for (const g of pastDrawGroups) {
      if (!groups.some((existing) => existing.drawId === g.drawId)) {
        groups.push(g);
      }
    }
    return groups;
  }, [
    currentDrawId,
    currentDrawWinners,
    currentDraw?.sequenceNumber,
    currentDraw?.businessDate,
    currentDraw?.scheduledDrawAt,
    detail?.currentDrawBusinessDate,
    detail?.currentScheduledDrawAt,
    pastDrawGroups,
  ]);
  const activeWinnerGroup =
    drawWinnerGroups.find((g) => g.drawId === selectedWinnerDrawId) ?? drawWinnerGroups[0] ?? null;
  const winners = activeWinnerGroup?.winners ?? [];
  const totalWinnersCount = drawWinnerGroups.reduce((sum, g) => sum + g.winners.length, 0);
  const allWinnerEntries = useMemo(
    () =>
      drawWinnerGroups.flatMap((g) =>
        g.winners.map((w) => ({ group: g, winner: w })),
      ),
    [drawWinnerGroups],
  );
  const currentStage = detail
    ? selectedDrawStage(detail, currentDraw, now)
    : activeSummary
      ? campaignCustomerStage(activeSummary)
      : "UPCOMING";
  const scheduledDrawAt =
    currentDraw?.scheduledDrawAt ||
    detail?.currentScheduledDrawAt ||
    (activeSummary as { currentScheduledDrawAt?: string | null } | null)?.currentScheduledDrawAt ||
    null;
  const scheduledDrawMs = scheduledDrawAt ? Date.parse(scheduledDrawAt) : NaN;
  const isDrawPreWindow =
    Number.isFinite(scheduledDrawMs) &&
    scheduledDrawMs - now > 0 &&
    scheduledDrawMs - now <= 10_000 &&
    currentStage !== "COMPLETED" &&
    winners.length === 0;
  const drawStatusNow = (results?.luckyDrawStatus || currentDraw?.drawStatus || "").toUpperCase();
  const isDrawingStatus = ["DRAWING", "DRAW_PENDING", "FINALIZING", "FROZEN"].includes(drawStatusNow);
  const isDrawPostWindow =
    currentStage !== "COMPLETED" &&
    winners.length === 0 &&
    (isDrawingStatus ||
      (Number.isFinite(scheduledDrawMs) &&
        now - scheduledDrawMs >= 0 &&
        now - scheduledDrawMs <= 60_000));
  const isDrawCriticalWindow = isDrawPreWindow || isDrawPostWindow;

  // Auto-open the Draw in Progress modal once when entering the draw window (logged-in users)
  useEffect(() => {
    if (!activeCampaignId || !currentDrawId || !isDrawCriticalWindow || !isPhysicalGoldUserLoggedIn()) return;
    const drawKey = `${activeCampaignId}:${currentDrawId}`;
    if (autoOpenedDrawWindowRef.current === drawKey) return;
    autoOpenedDrawWindowRef.current = drawKey;
    setLiveModalState({
      open: true,
      winner: winners[0],
      countdownSec: 12,
    });
  }, [activeCampaignId, currentDrawId, isDrawCriticalWindow, winners]);
  const filteredWinners = rankSearch.trim()
    ? winners.filter((w) => {
        const q = rankSearch.trim().toLowerCase();
        return (
          String(w.rank).includes(q) ||
          winnerDisplayName(w).toLowerCase().includes(q) ||
          String(w.publicWinnerId).toLowerCase().includes(q) ||
          (formatMaskedEmail(w.email) || "").toLowerCase().includes(q) ||
          (formatMaskedMobile(w.mobileNumber) || "").toLowerCase().includes(q) ||
          (w.rewardProductName || "").toLowerCase().includes(q)
        );
      })
    : winners;

  // Reset spotlight when search or campaign changes
  useEffect(() => {
    setSpotlightIndex(0);
    setInlineWinnerIdx(0);
    if (winnersScrollRef.current) {
      winnersScrollRef.current.scrollTo({ left: 0, behavior: "auto" });
    }
  }, [rankSearch, activeCampaignId, currentDrawId]);

  // Continuous infinite-loop auto-scroll for Live Draw (and any multi-campaign tab),
  // paused during the 10s before & 10s after an active draw so only that one campaign stays visible.
  useEffect(() => {
    if (
      currentList.length < 2 ||
      heroPaused ||
      isDrawCriticalWindow ||
      openDrawer !== "none" ||
      showHowToModal ||
      liveModalState.open ||
      Boolean(modalWinnerInfo)
    ) {
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setSelectedIndex((prev) => (prev + 1) % currentList.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [currentList.length, heroPaused, isDrawCriticalWindow, openDrawer, showHowToModal, liveModalState.open, modalWinnerInfo]);

  const nextUpcomingDraw = useMemo(() => {
    const schedule = detail?.luckyDrawSchedule ?? [];
    const upcoming = schedule
      .filter((d) => {
        const st = String(d.drawStatus ?? "").toUpperCase();
        if (st === "COMPLETED" || st === "CANCELLED" || st === "BLOCKED") return false;
        const ms = d.scheduledDrawAt ? Date.parse(d.scheduledDrawAt) : NaN;
        return Number.isFinite(ms) && ms > now;
      })
      .sort((a, b) => Date.parse(a.scheduledDrawAt!) - Date.parse(b.scheduledDrawAt!));
    if (upcoming.length > 0) {
      return {
        drawNumber: upcoming[0].drawNumber ?? null,
        scheduledDrawAt: upcoming[0].scheduledDrawAt!,
      };
    }
    if (scheduledDrawAt && Number.isFinite(scheduledDrawMs) && scheduledDrawMs > now) {
      return {
        drawNumber: currentDraw?.drawNumber ?? null,
        scheduledDrawAt,
      };
    }
    return null;
  }, [detail?.luckyDrawSchedule, scheduledDrawAt, scheduledDrawMs, currentDraw?.drawNumber, now]);

  const nextDrawCountdownStr = useMemo(() => {
    if (!nextUpcomingDraw) return null;
    const t = countdownParts(nextUpcomingDraw.scheduledDrawAt, now);
    if (!t || t.total <= 0) return null;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${t.days > 0 ? `${t.days}d ` : ""}${pad(t.hours)}h ${pad(t.minutes)}m ${pad(t.seconds)}s`;
  }, [nextUpcomingDraw, now]);

  const footerFlipCount = allWinnerEntries.length;

  // Cycle the slim single-line winner badge inside the footer bar across all draw winners
  useEffect(() => {
    if (footerFlipCount < 2 || heroPaused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setInlineWinnerIdx((prev) => (prev + 1) % footerFlipCount);
    }, 2800);
    return () => window.clearInterval(id);
  }, [footerFlipCount, heroPaused]);

  // Escape closes the Prizes / Winners overlay modal cleanly
  useEffect(() => {
    if (openDrawer === "none") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenDrawer("none");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openDrawer]);

  // Auto-scroll and spotlight winners one by one whenever the Winners drawer/tab is active
  useEffect(() => {
    if (
      openDrawer !== "winners" ||
      filteredWinners.length < 2 ||
      winnersPaused ||
      rankSearch.trim().length > 0
    ) {
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const id = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % filteredWinners.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, [openDrawer, filteredWinners.length, winnersPaused, rankSearch]);

  // Smoothly pan only the horizontal winners strip to keep the spotlighted winner visible
  useEffect(() => {
    if (openDrawer !== "winners" || filteredWinners.length === 0) return;
    const container = winnersScrollRef.current;
    if (!container) return;
    const card = container.children.item(spotlightIndex) as HTMLElement | null;
    if (!card) return;
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    if (maxScroll <= 4) return;
    const desiredLeft = card.offsetLeft - (container.clientWidth - card.offsetWidth) / 2;
    const clampedLeft = Math.max(0, Math.min(maxScroll, desiredLeft));
    container.scrollTo({ left: clampedLeft, behavior: "smooth" });
  }, [openDrawer, spotlightIndex, filteredWinners.length]);

  if (!campaigns.length || !activeSummary || !activeSubject) return null;

  const stage = detail
    ? selectedDrawStage(detail, currentDraw, now)
    : campaignCustomerStage(activeSummary);
  const opensAt = activeSubject.purchaseStartsAt;
  const closesAt = activeSubject.purchaseEndsAt;
  const banners = detail?.banners?.length
    ? [...detail.banners].sort((a, b) => a.displayOrder - b.displayOrder)
    : activeSubject.primaryBanner
      ? [activeSubject.primaryBanner]
      : [];

  const summaryRewards = (activeSummary as { rankRewards?: RankReward[] } | null)?.rankRewards;
  const rawRewards = detail?.rankRewards?.length
    ? detail.rankRewards
    : Array.isArray(summaryRewards)
      ? summaryRewards
      : [];
  const rewards = rawRewards.length
    ? [...rawRewards].sort((a, b) => a.rank - b.rank)
    : [];
  const winnerByRank = new Map<number, PublishedWinner>(winners.map((w) => [w.rank, w]));

  const winnerCount =
    currentDraw?.configuredWinnerCount ?? detail?.configuredWinnerCount ?? rewards.length;
  const activeMode = String(detail?.campaignMode ?? activeSummary.campaignMode ?? "")
    .trim()
    .toUpperCase();
  const summaryParticipantCount = (() => {
    const raw =
      (activeSummary as unknown as Record<string, unknown> | null)?.totalParticipants ??
      (activeSummary as unknown as Record<string, unknown> | null)?.participantCount ??
      (activeSummary as unknown as Record<string, unknown> | null)?.totalEligibleEntries;
    const n = Number(raw);
    return raw !== undefined && raw !== null && Number.isFinite(n) ? n : null;
  })();
  const visibleParticipantsCount =
    participantsTotal > 0 || isPhysicalGoldUserLoggedIn()
      ? participantsTotal
      : summaryParticipantCount;

  const chips: string[] = [];
  if (activeMode === "LIVE") chips.push("Live");
  else if (isTestUser && activeMode === "TEST") chips.push("Test");
  if (detail?.minimumWeightGrams) chips.push(`Min ${detail.minimumWeightGrams}g`);
  if (winnerCount) chips.push(`${winnerCount} ${winnerCount === 1 ? "Winner" : "Winners"}`);
  if (detail?.prizeCollectionMethods?.selfPickup) chips.push("Bonus Pickup Gift");
  if (visibleParticipantsCount !== null && visibleParticipantsCount > 0) {
    chips.push(`${visibleParticipantsCount} ${visibleParticipantsCount === 1 ? "Participant" : "Participants"}`);
  }

  const detailsUrl = `/physical-gold/campaigns/${activeSummary.campaignId}?view=${
    stage === "ACTIVE" || stage === "UPCOMING" ? "details" : "draw"
  }${stage === "ACTIVE" ? "#qualifying-products" : ""}`;

  const isFinishedWinnersView =
    stage === "COMPLETED" || activeTab === "winners";

  const ctaLabel =
    stage === "ACTIVE"
      ? "Shop Eligible Products"
      : stage === "UPCOMING"
        ? "View Lucky Draw"
        : isFinishedWinnersView
          ? "View Winners"
          : "View Draw Status";

  const navigateProtected = (targetUrl: string) => {
    if (!isPhysicalGoldUserLoggedIn()) {
      if (onlyRunning) {
        setPendingTargetUrl(targetUrl);
        setShowHowToModal(true);
        return;
      }
      navigate("/login", { state: { from: targetUrl } });
      return;
    }
    navigate(targetUrl);
  };

  const handlePrimaryCta = () => {
    if (stage === "ACTIVE" || stage === "UPCOMING") {
      navigateProtected(detailsUrl);
      return;
    }
    if (isFinishedWinnersView) {
      if (myWin) {
        navigateProtected("/physical-gold/campaigns?tab=prizes");
      } else if (winners.length > 1) {
        setOpenDrawer("winners");
      } else if (winners.length === 1) {
        setModalWinnerInfo(buildIdentifiedWinner(winners[0], undefined, rewards));
      } else {
        navigateProtected(detailsUrl);
      }
      return;
    }
    if (!isPhysicalGoldUserLoggedIn()) {
      navigateProtected(detailsUrl);
      return;
    }
    // Keep user on dashboard: open honest Live Waiting modal (or winning spin) in place!
    setLiveModalState({
      open: true,
      winner: winners[0],
      countdownSec: 12,
    });
  };

  const hasUnclaimedPrize = myPrizes.some((p) => p.claimAvailable);
  const unclaimedPrize = myPrizes.find((p) => p.claimAvailable) ?? null;
  const myWin = activeCampaignId
    ? myPrizes.find(
        (p) => p.campaignId === activeCampaignId && (!currentDrawId || p.drawId === currentDrawId),
      ) ?? null
    : null;

  const activeFlipWinner = winners.length > 0 ? winners[inlineWinnerIdx % winners.length] : null;
  const heroWinnerFlip = myWin ? (
    <div className="og-hero-flip-wrap">
      <button
        type="button"
        className="og-hero-winner-flip is-you-won"
        onClick={() => navigate("/physical-gold/campaigns?tab=prizes")}
        aria-label={`You won Rank ${myWin.winningRank}: ${myWin.rewardProductName}`}
      >
        <div className="og-hero-flip-inner">
          <span className="og-hero-flip-badge">
            <Crown size={12} /> YOU WON
          </span>
          <span className="og-hero-flip-copy">
            <strong>Rank #{myWin.winningRank} · {myWin.rewardProductName}</strong>
            <small>{myWin.claimAvailable ? "Tap to claim your prize now" : "Tap to view prize delivery"}</small>
          </span>
          <ArrowRight size={15} className="og-hero-flip-arrow" />
        </div>
      </button>
      <button
        type="button"
        className="og-hero-details-link"
        onClick={() => navigate(`/physical-gold/campaigns/${activeSummary.campaignId}?view=draw`)}
      >
        View full draw details →
      </button>
    </div>
  ) : activeFlipWinner ? (
    <div className="og-hero-flip-wrap">
      <button
        type="button"
        className={`og-hero-winner-flip ${rankTierClass(activeFlipWinner.rank)}`}
        onClick={() => {
          if (winners.length > 1) setOpenDrawer("winners");
          else setModalWinnerInfo(buildIdentifiedWinner(activeFlipWinner, undefined, rewards));
        }}
        aria-label={`Winner rank ${activeFlipWinner.rank}: ${winnerDisplayName(activeFlipWinner)}`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeFlipWinner.rank}:${activeFlipWinner.publicWinnerId}`}
            className="og-hero-flip-inner"
            initial={reduced ? false : { rotateX: -85, opacity: 0, y: 6 }}
            animate={{ rotateX: 0, opacity: 1, y: 0 }}
            exit={reduced ? undefined : { rotateX: 85, opacity: 0, y: -6 }}
            transition={{ duration: reduced ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="og-hero-flip-badge">
              <Crown size={12} /> #{activeFlipWinner.rank}
            </span>
            <span className="og-hero-flip-copy">
              <strong>{winnerDisplayName(activeFlipWinner)}</strong>
              <small>Won {activeFlipWinner.rewardProductName}</small>
            </span>
            <ArrowRight size={15} className="og-hero-flip-arrow" />
          </motion.div>
        </AnimatePresence>
      </button>
      <button
        type="button"
        className="og-hero-details-link"
        onClick={() => navigate(`/physical-gold/campaigns/${activeSummary.campaignId}?view=draw`)}
      >
        View full draw details →
      </button>
    </div>
  ) : undefined;

  const openRankAction = (rank: number) => {
    const win = winnerByRank.get(rank);
    if (win) {
      setModalWinnerInfo(buildIdentifiedWinner(win, undefined, rewards));
      return;
    }
    navigate(`/physical-gold/campaigns/${activeSummary.campaignId}?view=draw`);
  };

  const stepWinnerSpotlight = (dir: -1 | 1) => {
    if (filteredWinners.length === 0) return;
    setSpotlightIndex((prev) => (prev + dir + filteredWinners.length) % filteredWinners.length);
  };

  const loadMoreParticipants = async () => {
    if (!activeCampaignId || !currentDrawId || loadingMoreParticipants || participantsLast) return;
    setLoadingMoreParticipants(true);
    try {
      const nextPage = participantsPage + 1;
      const pub = await fetchPublicParticipants(activeCampaignId, currentDrawId, nextPage, 20);
      const items = pub?.content ?? [];
      setParticipants((prev) => [
        ...prev,
        ...items.filter((item) => !prev.some((row) => row.publicParticipantId === item.publicParticipantId)),
      ]);
      setParticipantsPage(pub?.number ?? nextPage);
      if (typeof pub?.totalElements === "number") setParticipantsTotal(pub.totalElements);
      setParticipantsLast(pub?.last ?? true);
    } catch {
      // silent fallback
    } finally {
      setLoadingMoreParticipants(false);
    }
  };

  const filteredParticipants = participantSearch.trim()
    ? participants.filter((p) => {
        const q = participantSearch.trim().toLowerCase();
        return (
          (p.maskedName || "").toLowerCase().includes(q) ||
          String(p.publicParticipantId).toLowerCase().includes(q)
        );
      })
    : participants;

  const canCycle = currentList.length > 1 && !isDrawCriticalWindow;
  const showHubChrome = campaigns.length > 1 || availableTabs.length > 1;
  const showMiniTicker =
    !heroInView &&
    !miniTickerDismissed &&
    !liveModalState.open &&
    !modalWinnerInfo &&
    (winners.length > 0 || stage === "AWAITING_RESULTS");

  return (
    <section
      ref={heroSectionRef}
      id="live-campaigns"
      className="og-hub-wrap mb-5"
      aria-label="Live Campaigns & Lucky Draws"
      onMouseEnter={() => setHeroPaused(true)}
      onMouseLeave={() => setHeroPaused(false)}
      onFocusCapture={() => setHeroPaused(true)}
      onBlurCapture={() => setHeroPaused(false)}
      onTouchStart={() => setHeroPaused(true)}
    >
      {/* Compact Hub Filter Pills + My Entries / My Prizes shortcuts */}
      <div className="og-hub-topbar">
        <div className="og-hub-tabs" role="tablist" aria-label="Campaign status">
          {showHubChrome ? (
            availableTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={`og-hub-tab ${activeTab === tab ? "is-active" : ""} ${tab === "live" ? "is-live" : ""}`}
                onClick={() => {
                  setActiveTab(tab);
                  setSelectedIndex(0);
                }}
              >
                {tab === "live" && <i className="og-hub-live-dot" aria-hidden="true" />}
                {TAB_LABELS[tab]}
                <span>{grouped[tab].length}</span>
              </button>
            ))
          ) : (
            <span className="og-hub-single-label">
              <Crown size={14} /> Featured Lucky Draw
            </span>
          )}
        </div>

        <div className="og-hub-shortcuts">
          <button
            type="button"
            className="og-hub-link"
            onClick={() => navigate(`/physical-gold/draws/${activeSummary.campaignId}`)}
          >
            <Trophy size={14} /> Draw Board
          </button>
          <button
            type="button"
            className="og-hub-link"
            onClick={() => navigateProtected("/physical-gold/campaigns?tab=entries")}
          >
            <Ticket size={14} /> My Participations
          </button>
          <button
            type="button"
            className="og-hub-link relative"
            onClick={() => navigateProtected("/physical-gold/campaigns?tab=prizes")}
          >
            <Gift size={14} /> My Prizes
            {hasUnclaimedPrize && <i className="og-hub-prize-dot" aria-label="Unclaimed prize" />}
          </button>
        </div>
      </div>

      {unclaimedPrize && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-sm">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#8B6914] text-white">
              <Gift size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-[#6B4C00]">
                You have an unclaimed prize!
              </p>
              <p className="truncate text-[11px] text-[#7A6500]">
                {unclaimedPrize.rewardProductName} · Rank #{unclaimedPrize.winningRank}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#8B6914] px-3.5 py-2 text-[12px] font-bold text-white shadow-sm transition hover:bg-[#76570F]"
            onClick={() => navigate("/physical-gold/campaigns?tab=prizes")}
          >
            Claim Prize <ArrowRight size={14} />
          </button>
        </div>
      )}

      {!isPhysicalGoldUserLoggedIn() &&
        (isDrawCriticalWindow ||
          stage === "AWAITING_RESULTS" ||
          (Number.isFinite(scheduledDrawMs) &&
            scheduledDrawMs - now > 0 &&
            scheduledDrawMs - now <= 15 * 60 * 1000)) && (
          <div
            className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CA8A04] bg-gradient-to-r from-[#1C1917] to-[#292524] px-4 py-3 text-white shadow-sm"
            role="status"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#CA8A04]/25 text-[#FDE047]">
                <Crown size={17} />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[13px] font-extrabold text-[#FDE047]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#FDE047]" />
                  {stage === "AWAITING_RESULTS"
                    ? "Lucky Draw Is Happening Now!"
                    : "Lucky Draw Is About to Start!"}
                </p>
                <p className="text-[11.5px] text-white/85">
                  Sign in now to watch the live wheel and see who the winner is.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#CA8A04] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#A16207] cursor-pointer"
              onClick={() => navigate("/login", { state: { from: window.location.pathname } })}
            >
              Sign In to See Winner <ArrowRight size={13} />
            </button>
          </div>
        )}

      {isTestUser && activeMode === "LIVE" && (
        <div
          className="mb-3 flex items-center gap-2.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-[12.5px] font-semibold text-amber-900 shadow-sm"
          role="alert"
        >
          <AlertCircle size={15} className="shrink-0 text-amber-600" />
          <span>
            <strong>Live Campaign Alert:</strong> This is a <strong>LIVE</strong> campaign (test user preview).
          </span>
        </div>
      )}

      {/* Main Split Campaign Hero — compact height so storefront products show right below */}
      <div className="og-hub-hero-shell">
        <CampaignHeroCard
          campaign={activeSubject}
          banners={banners}
          stage={stage}
          opensAt={opensAt}
          closesAt={closesAt}
          drawAt={nextUpcomingDraw?.scheduledDrawAt ?? scheduledDrawAt}
          drawLabel={
            nextUpcomingDraw?.drawNumber
              ? `Draw #${nextUpcomingDraw.drawNumber} Starts In`
              : "Draw Starts In"
          }
          now={now}
          chips={chips}
          onChipClick={() => setOpenDrawer("participants")}
          ctaLabel={ctaLabel}
          customCta={isFinishedWinnersView || stage === "AWAITING_RESULTS" ? heroWinnerFlip : undefined}
          onCtaClick={handlePrimaryCta}
          onBannerClick={handlePrimaryCta}
          className="og-hub-hero-compact"
        />

        {/* Single slim interaction bar (default collapsed so dashboard stays neat!) */}
        <div className="og-hub-footer-bar">
          <div className="og-hub-footer-left">
            {canCycle && (
              <div className="og-hub-pager" aria-label="Switch campaign">
                <button
                  type="button"
                  className="og-hub-pager-btn"
                  aria-label="Previous campaign"
                  onClick={() => setSelectedIndex((i) => (i - 1 + currentList.length) % currentList.length)}
                >
                  <ChevronLeft size={14} />
                </button>
                <div className="og-hub-dots" role="tablist" aria-label="Choose campaign">
                  {currentList.map((c, idx) => (
                    <button
                      key={c.campaignId}
                      type="button"
                      aria-label={`View ${c.name}`}
                      aria-selected={idx === safeIndex}
                      className={idx === safeIndex ? "is-active" : ""}
                      onClick={() => setSelectedIndex(idx)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="og-hub-pager-btn"
                  aria-label="Next campaign"
                  onClick={() => setSelectedIndex((i) => (i + 1) % currentList.length)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}

            {(() => {
              if (stage === "AWAITING_RESULTS" && currentDrawWinners.length === 0) {
                return (
                  <span className="og-hub-awaiting-pill">
                    <i className="og-hub-await-dot" aria-hidden="true" />
                    Waiting for admin to run draw — wheel opens automatically
                  </span>
                );
              }

              const activeWinnerEntry =
                allWinnerEntries.length > 0
                  ? allWinnerEntries[inlineWinnerIdx % allWinnerEntries.length]
                  : null;
              const drawLabel = nextUpcomingDraw?.drawNumber
                ? `Draw #${nextUpcomingDraw.drawNumber} Starts In`
                : "Draw Starts In";

              return (
                <>
                  {nextDrawCountdownStr && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37] bg-gradient-to-r from-[#26124A] to-[#3B1B70] px-3 py-1 text-[11.5px] font-semibold text-white shadow-sm"
                      aria-live="off"
                    >
                      <Clock size={12} className="shrink-0 text-[#FDE047]" />
                      <span className="text-[#FDE047]/95">{drawLabel}</span>
                      <strong className="font-mono font-extrabold text-[#FDE047]">
                        {nextDrawCountdownStr}
                      </strong>
                    </span>
                  )}
                  {activeWinnerEntry && (
                    <button
                      type="button"
                      className="og-hub-inline-winner"
                      onClick={() => {
                        setSelectedWinnerDrawId(activeWinnerEntry.group.drawId);
                        setOpenDrawer("winners");
                      }}
                      aria-label="Open draw-wise winners"
                    >
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={`${activeWinnerEntry.group.drawId}:${activeWinnerEntry.winner.rank}:${activeWinnerEntry.winner.publicWinnerId}`}
                          className="inline-flex items-center gap-1.5"
                          initial={reduced ? false : { rotateX: -75, opacity: 0, y: 4 }}
                          animate={{ rotateX: 0, opacity: 1, y: 0 }}
                          exit={reduced ? undefined : { rotateX: 75, opacity: 0, y: -4 }}
                          transition={{ duration: reduced ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <Crown size={12} className="shrink-0" />
                          <strong>
                            Draw #{activeWinnerEntry.group.sequenceNumber} Winner:{" "}
                            {winnerDisplayName(activeWinnerEntry.winner)}
                          </strong>
                          <span>· {activeWinnerEntry.winner.rewardProductName}</span>
                        </motion.span>
                      </AnimatePresence>
                    </button>
                  )}
                </>
              );
            })()}
          </div>

          <div className="og-hub-footer-right">
            {rewards.length > 0 && (
              <button
                type="button"
                className={`og-hub-toggle-chip ${openDrawer === "prizes" ? "is-open" : ""}`}
                aria-expanded={openDrawer === "prizes"}
                aria-label={`View Prizes (${rewards.length})`}
                title={`Prizes (${rewards.length})`}
                onClick={() => setOpenDrawer((d) => (d === "prizes" ? "none" : "prizes"))}
              >
                <Trophy size={13} /> {rewards.length}
              </button>
            )}
            {totalWinnersCount > 0 && (
              <button
                type="button"
                className={`og-hub-toggle-chip is-gold ${openDrawer === "winners" ? "is-open" : ""}`}
                aria-expanded={openDrawer === "winners"}
                aria-label={`View Winners (${totalWinnersCount})`}
                title={`Winners (${totalWinnersCount})`}
                onClick={() => setOpenDrawer((d) => (d === "winners" ? "none" : "winners"))}
              >
                <Crown size={13} /> {totalWinnersCount}
              </button>
            )}
            <button
              type="button"
              className={`og-hub-toggle-chip ${openDrawer === "participants" ? "is-open" : ""}`}
              aria-expanded={openDrawer === "participants"}
              aria-label={`View Verified Participants (${visibleParticipantsCount ?? 0})`}
              title={`Verified Participants (${visibleParticipantsCount ?? 0})`}
              onClick={() => setOpenDrawer((d) => (d === "participants" ? "none" : "participants"))}
            >
              <Users size={13} /> {visibleParticipantsCount ?? 0}
            </button>
            <button
              type="button"
              className={`og-hub-toggle-chip is-howto ${showHowToModal ? "is-open" : ""}`}
              aria-expanded={showHowToModal}
              onClick={(e) => {
                e.stopPropagation();
                setPendingTargetUrl(null);
                setShowHowToModal(true);
              }}
            >
              <HelpCircle size={13} /> How to Participate
            </button>
          </div>
        </div>
      </div>

      {/* Overlay Modal for Prizes (1-N Ranks) — enhanced card layout */}
      {openDrawer === "prizes" &&
        rewards.length > 0 &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Campaign prize ranks"
            onClick={() => setOpenDrawer("none")}
          >
            <div
              className={`flex max-h-[86vh] w-full flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/60 bg-[#FFFDF7] text-[#1F1709] shadow-[0_26px_64px_rgba(15,10,0,0.4)] ${
                rewards.length === 1 ? "max-w-lg" : "max-w-2xl"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#EFE3C2] bg-gradient-to-r from-[#26124A] via-[#341862] to-[#1D0C3A] px-5 py-4 text-white">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#FDE047]">
                    <Trophy size={11} /> {activeSummary.name}
                  </span>
                  <h3 className="mt-1.5 text-lg font-extrabold tracking-tight text-white">
                    Prize Ranks ({rewards.length})
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close prizes modal"
                  onClick={() => setOpenDrawer("none")}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Prize Cards */}
              <div
                className={`grid gap-3 overflow-y-auto p-4 sm:p-5 ${
                  rewards.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                }`}
                aria-label="Campaign prize ranks"
              >
                {rewards.map((r) => {
                  const metaParts = getRewardMetaParts(r);
                  const prizeName = r.productName || r.productNameSnapshot || "Lucky Draw Prize";
                  const rankColors =
                    r.rank === 1
                      ? "bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#B45309] text-[#1A1200] shadow-sm"
                      : r.rank === 2
                        ? "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900"
                        : r.rank === 3
                          ? "bg-gradient-to-br from-amber-600 to-amber-800 text-white"
                          : "bg-[#26124A] text-[#FDE047]";
                  return (
                    <button
                      key={r.rewardId ?? r.rank}
                      type="button"
                      onClick={() => {
                        setOpenDrawer("none");
                        navigateProtected(detailsUrl);
                      }}
                      className="group flex w-full items-center gap-3.5 rounded-2xl border border-[#E6D4A1] bg-gradient-to-br from-white to-[#FAF3E0]/70 p-3.5 text-left transition cursor-pointer hover:-translate-y-0.5 hover:border-[#C59B27] hover:shadow-md"
                    >
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E6D4A1] bg-white p-1 shadow-xs">
                        <SafeImage
                          src={getRewardThumb(r)}
                          alt={prizeName}
                          fallback={
                            <div className="flex h-full w-full items-center justify-center rounded-lg bg-[#FEF8E6] text-[#8B6914]">
                              <Gift size={22} />
                            </div>
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${rankColors}`}
                          >
                            Rank #{r.rank}
                          </span>
                        </div>
                        <p className="mt-1 text-[13.5px] font-bold leading-snug text-[#1F1709] group-hover:text-[#6B4C00]">
                          {prizeName}
                        </p>
                        {metaParts.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {metaParts.map((part) => (
                              <span
                                key={part}
                                className="rounded-md border border-[#E8D8AC] bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-[#6B5420]"
                              >
                                {part}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <ArrowRight
                        size={15}
                        className="shrink-0 text-[#8B6914] opacity-70 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Overlay Modal for Verified Participants */}
      {openDrawer === "participants" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Verified participants"
            onClick={() => setOpenDrawer("none")}
          >
            <div
              className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/60 bg-[#FFFDF7] text-[#1F1709] shadow-[0_26px_64px_rgba(15,10,0,0.4)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#EFE3C2] bg-gradient-to-r from-[#26124A] via-[#341862] to-[#1D0C3A] px-5 py-4 text-white">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#FDE047]">
                    <Users size={11} /> {activeSummary.name}
                  </span>
                  <h3 className="mt-1.5 text-lg font-extrabold tracking-tight text-white">
                    Verified Participants ({visibleParticipantsCount ?? participants.length})
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close participants modal"
                  onClick={() => setOpenDrawer("none")}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="overflow-y-auto p-4 sm:p-5">
                {!isPhysicalGoldUserLoggedIn() ? (
                  <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF8E6] text-[#8B6914]">
                      <Users size={22} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1F1709]">
                        Sign in to view verified participants
                      </p>
                      <p className="mt-1 text-xs text-[#6B5830]">
                        {visibleParticipantsCount
                          ? `${visibleParticipantsCount} verified ${visibleParticipantsCount === 1 ? "participant has" : "participants have"} joined this draw.`
                          : "Participant details are visible to signed-in members."}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B6914] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#76570F] cursor-pointer"
                      onClick={() => {
                        setOpenDrawer("none");
                        navigate("/login", { state: { from: window.location.pathname } });
                      }}
                    >
                      Sign In <ArrowRight size={14} />
                    </button>
                  </div>
                ) : participants.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF8E6] text-[#8B6914]">
                      <Users size={22} />
                    </div>
                    <p className="text-sm font-semibold text-[#5C4A22]">
                      No verified participants in this draw yet.
                    </p>
                    {stage === "ACTIVE" && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B6914] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#76570F] cursor-pointer"
                        onClick={() => {
                          setOpenDrawer("none");
                          handlePrimaryCta();
                        }}
                      >
                        Shop Eligible Products <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {participants.length > 6 && (
                      <label className="mb-3 flex items-center gap-2 rounded-xl border border-[#E6D4A1] bg-white px-3 py-2 text-xs text-[#1F1709]">
                        <Search size={14} className="shrink-0 text-[#8B6914]" />
                        <input
                          type="text"
                          value={participantSearch}
                          onChange={(e) => setParticipantSearch(e.target.value)}
                          placeholder="Search participant name or entry #…"
                          aria-label="Search participants"
                          className="w-full bg-transparent outline-none placeholder:text-[#9A8862]"
                        />
                      </label>
                    )}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {filteredParticipants.map((p) => {
                        const initials =
                          (p.maskedName || "P")
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((s) => s[0])
                            .join("")
                            .toUpperCase() || "P";
                        const statusUpper = String(p.participationStatus || "").toUpperCase();
                        const isWinnerStatus = statusUpper === "WINNER" && currentDrawWinners.length > 0;
                        const displayStatus =
                          statusUpper === "WINNER" && currentDrawWinners.length === 0
                            ? "QUALIFIED"
                            : statusUpper || "QUALIFIED";
                        return (
                          <div
                            key={p.publicParticipantId}
                            className={`flex items-center gap-3 rounded-xl border p-3 ${
                              isWinnerStatus
                                ? "border-[#D4AF37] bg-[#FEF8E6]/80"
                                : "border-[#E6D4A1] bg-white"
                            }`}
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#26124A] to-[#43207C] text-xs font-extrabold text-[#FDE047]">
                              {initials}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-bold text-[#1F1709]">
                                {p.maskedName}
                              </p>
                              <p className="text-[11px] font-medium text-[#7A6538]">
                                Entry #{p.publicParticipantId}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                isWinnerStatus
                                  ? "bg-[#8B6914] text-white"
                                  : "border border-emerald-300 bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {displayStatus}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    {!participantsLast && participants.length < participantsTotal && (
                      <div className="mt-4 flex justify-center">
                        <button
                          type="button"
                          disabled={loadingMoreParticipants}
                          onClick={() => void loadMoreParticipants()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37] bg-white px-4 py-1.5 text-xs font-bold text-[#6B4C00] transition hover:bg-[#FAF3E0] disabled:opacity-50 cursor-pointer"
                        >
                          {loadingMoreParticipants ? "Loading…" : "Load More Participants"}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Overlay Modal for Published Winners (Draw-Wise Horizontal Spotlight Deck) */}
      {openDrawer === "winners" &&
        drawWinnerGroups.length > 0 &&
        createPortal(
          <div
            className="og-hub-overlay-mask"
            role="dialog"
            aria-modal="true"
            aria-label="Published winners"
            onClick={() => setOpenDrawer("none")}
          >
          <div className={`og-hub-overlay-card og-hub-winners-strip ${filteredWinners.length === 1 ? "is-single" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="og-hub-winners-head">
              <span>
                <Crown size={14} /> Published Winners ({totalWinnersCount})
                {filteredWinners.length > 1 && (
                  <em className="og-hub-spotlight-count" aria-live="off">
                    {Math.min(spotlightIndex + 1, filteredWinners.length)} / {filteredWinners.length}
                  </em>
                )}
              </span>
              <div className="og-hub-winners-controls">
                {winners.length > 4 && (
                  <label className="og-hub-search">
                    <Search size={13} />
                    <input
                      type="text"
                      value={rankSearch}
                      onChange={(e) => setRankSearch(e.target.value)}
                      placeholder="Search rank or entry…"
                      aria-label="Search winners by rank or entry"
                    />
                  </label>
                )}
                {filteredWinners.length > 1 && (
                  <div className="og-hub-scroll-arrows" aria-label="Scroll winners">
                    <button
                      type="button"
                      aria-label="Previous winner"
                      onClick={() => stepWinnerSpotlight(-1)}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Next winner"
                      onClick={() => stepWinnerSpotlight(1)}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="og-hub-overlay-close"
                  aria-label="Close winners modal"
                  onClick={() => setOpenDrawer("none")}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            {drawWinnerGroups.length > 0 && (
              <div
                className="mb-3 flex flex-wrap items-center gap-1.5"
                role="tablist"
                aria-label="Select draw to view winners"
              >
                {drawWinnerGroups.map((g) => {
                  const isActiveDraw = activeWinnerGroup?.drawId === g.drawId;
                  const dateLabel = g.businessDate
                    ? g.businessDate
                    : g.scheduledDrawAt
                      ? new Date(g.scheduledDrawAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "";
                  return (
                    <button
                      key={g.drawId}
                      type="button"
                      role="tab"
                      aria-selected={isActiveDraw}
                      onClick={() => {
                        setSelectedWinnerDrawId(g.drawId);
                        setSpotlightIndex(0);
                        setRankSearch("");
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-bold transition cursor-pointer ${
                        isActiveDraw
                          ? "border-[#8B6914] bg-[#26124A] text-[#FDE047] shadow-xs"
                          : "border-[#E1D5BD] bg-white text-[#4F4637] hover:border-[#D4AF37]"
                      }`}
                    >
                      <span>Draw #{g.sequenceNumber}</span>
                      {dateLabel && <span className="opacity-80">· {dateLabel}</span>}
                      <span className="rounded-full bg-black/15 px-1.5 py-0.2 text-[10px]">
                        {g.winners.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div
              ref={winnersScrollRef}
              className="og-hub-winners-hscroll"
              role="list"
              aria-label="Published winners"
              onMouseEnter={() => setWinnersPaused(true)}
              onMouseLeave={() => setWinnersPaused(false)}
              onFocusCapture={() => setWinnersPaused(true)}
              onBlurCapture={() => setWinnersPaused(false)}
              onTouchStart={() => setWinnersPaused(true)}
            >
              {filteredWinners.map((w, idx) => {
                const isMyRank = Boolean(myWin && myWin.winningRank === w.rank);
                const maskedEmail = formatMaskedEmail(w.email);
                const maskedMobile = formatMaskedMobile(w.mobileNumber);
                return (
                <article
                  key={`${w.rank}:${w.publicWinnerId}`}
                  role="listitem"
                  className={`og-hub-winner-card ${rankTierClass(w.rank)} ${filteredWinners.length > 1 && idx === spotlightIndex ? "is-spotlight" : ""} ${isMyRank ? "is-you" : ""}`}
                >
                  <div className="og-hub-winner-card-top">
                    <span className="og-winner-avatar-wrap" aria-hidden="true">
                      {w.rank === 1 && (
                        <span className="og-winner-crown-badge"><Crown size={10} strokeWidth={2.4} /></span>
                      )}
                      <span className="og-hub-winner-initials">
                        {winnerDisplayName(w).split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase() || "W"}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <strong className="flex items-center gap-1">
                        <span className="truncate">{winnerDisplayName(w)}</span>
                        {isMyRank && <em className="og-you-badge">YOU</em>}
                      </strong>
                      <small>Entry #{w.publicWinnerId}</small>
                    </div>
                    <span className="og-hub-winner-rank">#{w.rank}</span>
                  </div>
                  <p className="og-hub-winner-prize" title={w.rewardProductName}>
                    <Gift size={11} /> {w.rewardProductName}
                  </p>
                  {(maskedEmail || maskedMobile) && (
                    <div className="flex flex-col gap-0.5 text-[11px] text-[#6b5830]">
                      {maskedEmail && (
                        <span className="inline-flex items-center gap-1 truncate" title={maskedEmail}>
                          <Mail size={10} className="shrink-0" /> <span className="truncate">{maskedEmail}</span>
                        </span>
                      )}
                      {maskedMobile && (
                        <span className="inline-flex items-center gap-1 truncate" title={maskedMobile}>
                          <Phone size={10} className="shrink-0" /> <span className="truncate">{maskedMobile}</span>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="og-hub-winner-card-actions">
                    <button
                      type="button"
                      className="og-hub-mini-btn is-gold"
                      onClick={() => {
                        setOpenDrawer("none");
                        if (isMyRank) navigate("/physical-gold/campaigns?tab=prizes");
                        else setModalWinnerInfo(buildIdentifiedWinner(w, undefined, rewards));
                      }}
                    >
                      {isMyRank ? (myWin?.claimAvailable ? "Claim" : "Track") : "View Winner"}
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* Honest waiting room -> 12s Countdown -> 2s Preparing -> Wheel Spin + Fireworks -> Winner -> Auto-close (never auto-close for logged-in winner!) */}
      {liveModalState.open && (
        <LiveDrawRevealModal
          campaignName={activeSummary.name}
          winner={liveModalState.winner}
          participants={participants}
          participantsTotal={participantsTotal}
          rewards={rewards}
          scheduledDrawAt={scheduledDrawAt}
          serverNow={now}
          countdownSec={liveModalState.countdownSec}
          prepSec={2}
          spinDurationSec={30}
          autoCloseSec={4}
          isCurrentUserWinner={Boolean(
            myWin && (!liveModalState.winner || liveModalState.winner.rank === myWin.winningRank),
          )}
          claimAvailable={Boolean(myWin?.claimAvailable)}
          onClaimPrize={() => {
            setLiveModalState((s) => ({ ...s, open: false }));
            navigate("/physical-gold/campaigns?tab=prizes");
          }}
          onViewDetails={() => {
            setLiveModalState((s) => ({ ...s, open: false }));
            navigate(`/physical-gold/campaigns/${activeSummary.campaignId}?view=draw`);
          }}
          onClose={() => setLiveModalState((s) => ({ ...s, open: false }))}
        />
      )}

      {/* Clickable Rank Winner Details Modal */}
      {modalWinnerInfo && (
        <WinnerIdentifiedModal
          winner={modalWinnerInfo}
          isCurrentUserWinner={Boolean(myWin && myWin.winningRank === modalWinnerInfo.rank)}
          claimAvailable={Boolean(myWin?.claimAvailable)}
          onClaimPrize={() => {
            setModalWinnerInfo(null);
            navigate("/physical-gold/campaigns?tab=prizes");
          }}
          onClose={() => setModalWinnerInfo(null)}
        />
      )}

      {/* Floating Corner Live Mini-Ticker when user scrolls below hero */}
      {showMiniTicker && (
        <div className="og-floating-ticker" role="status" aria-live="polite">
          <button
            type="button"
            className="og-floating-ticker-main"
            onClick={() => {
              if (myWin) {
                navigate("/physical-gold/campaigns?tab=prizes");
              } else if (winners.length > 1) {
                setOpenDrawer("winners");
              } else if (winners.length === 1) {
                setModalWinnerInfo(buildIdentifiedWinner(winners[0], undefined, rewards));
              } else {
                setLiveModalState({ open: true, winner: undefined, countdownSec: 12 });
              }
            }}
          >
            {myWin ? (
              <>
                <span className="og-floating-icon is-gold"><Crown size={13} /></span>
                <span className="og-floating-copy">
                  <strong>You won {myWin.rewardProductName}!</strong>
                  <small>{myWin.claimAvailable ? "Tap to claim your prize" : "View delivery status"}</small>
                </span>
              </>
            ) : winners.length > 0 ? (
              <>
                <span className="og-floating-icon is-gold"><Trophy size={13} /></span>
                <span className="og-floating-copy">
                  <strong>#{winners[0].rank} {winnerDisplayName(winners[0])}</strong>
                  <small>Won {winners[0].rewardProductName} · {winners.length > 1 ? "View All Winners" : "View Winner"}</small>
                </span>
              </>
            ) : (
              <>
                <span className="og-floating-icon is-live"><i aria-hidden="true" /></span>
                <span className="og-floating-copy">
                  <strong>{activeSummary.name}</strong>
                  <small>Awaiting admin draw · View status</small>
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            className="og-floating-close"
            aria-label="Dismiss draw ticker"
            onClick={() => setMiniTickerDismissed(true)}
          >
            <X size={13} />
          </button>
        </div>
      )}
      <HowToParticipateModal
        open={showHowToModal}
        redirectTo={pendingTargetUrl}
        onClose={() => {
          setShowHowToModal(false);
          setPendingTargetUrl(null);
        }}
      />
    </section>
  );
};
