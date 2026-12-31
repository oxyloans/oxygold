import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Gift,
  HelpCircle,
  Landmark,
  Lightbulb,
  LogIn,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Video,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { CAMPAIGN_FAQS, CAMPAIGN_TERMS } from "./CampaignTermsAndFaq";
import { isPhysicalGoldUserLoggedIn } from "./CartContext";
import step1Video from "../assets/step/Telugu_Version/Register & Complete your profile.mp4";
import step2Video from "../assets/step/Telugu_Version/Explore campaigns &Lucky draws.mp4";
import step3Video from "../assets/step/Telugu_Version/Choose product &Add to cart.mp4";
import step4Video from "../assets/step/Telugu_Version/Choose your payment method.mp4";
import step5Video from "../assets/step/Telugu_Version/Add money to your oxygold.ai wallet.mp4";
import step6Video from "../assets/step/Telugu_Version/Track your order &rewards.mp4";
import fullTeluguVideo from "../assets/step/Telugu_Version/Full video in telugu.mp4";

type ModalTab = "steps" | "terms" | "faq";
type VideoStepKey = 1 | 2 | 3 | 4 | 5 | 6 | "full";

const STEP_VIDEOS: Record<Exclude<VideoStepKey, "full">, string> = {
  1: step1Video,
  2: step2Video,
  3: step3Video,
  4: step4Video,
  5: step5Video,
  6: step6Video,
};

interface HowToParticipateModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: ModalTab;
  redirectTo?: string | null;
}

const PARTICIPATION_STEPS = [
  {
    number: 1,
    title: "Register & Complete Your Profile",
    icon: UserCheck,
    bullets: [
      "Enter your 10-digit mobile number and verify using OTP.",
      "Complete your profile with your name, email, mobile number and other required details.",
      "Add your delivery address if you prefer Home Delivery, or choose Self-Pickup.",
    ],
  },
  {
    number: 2,
    title: "Explore Campaigns & Lucky Draws",
    icon: Trophy,
    bullets: [
      "Visit the Campaigns / Lucky Draw section.",
      "Explore Upcoming, Active and Completed campaigns.",
      "Check campaign dates, minimum qualifying gold weight, rewards and your participation status.",
    ],
  },
  {
    number: 3,
    title: "Choose Products & Add to Cart",
    icon: ShoppingBag,
    bullets: [
      "Open your preferred campaign and browse eligible products.",
      "Add products to your cart.",
      "Check your qualifying gold weight and choose Home Delivery or Self-Pickup.",
      "Apply a coupon if available.",
    ],
  },
];

export default function HowToParticipateModal({
  open,
  onClose,
  initialTab = "steps",
  redirectTo = null,
}: HowToParticipateModalProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeVideo, setActiveVideo] = useState<VideoStepKey | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveVideo(null);
      return;
    }
    setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const isLoggedIn = isPhysicalGoldUserLoggedIn();

  const switchTab = (tab: ModalTab) => {
    setActiveTab(tab);
    setActiveVideo(null);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleVideo = (key: VideoStepKey) => {
    setActiveVideo((prev) => (prev === key ? null : key));
  };

  const renderStepVideoPlayer = (stepKey: Exclude<VideoStepKey, "full">, title: string) => {
    const isExpanded = activeVideo === stepKey;
    return (
      <div className="mt-3 border-t border-[#F2E8CA] pt-2.5">
        <button
          type="button"
          onClick={() => toggleVideo(stepKey)}
          aria-expanded={isExpanded}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
            isExpanded
              ? "bg-[#26124A] text-[#FDE047]"
              : "border border-[#D8C48E] bg-[#FAF3E0] text-[#5C4308] hover:border-[#8B6914] hover:bg-[#F5E8C7]"
          }`}
        >
          {isExpanded ? <ChevronUp size={14} /> : <Play size={13} className="fill-current" />}
          <span>{isExpanded ? "Hide Step Video" : "Watch Step Video (Telugu)"}</span>
        </button>

        {isExpanded && (
          <div className="mt-2.5 overflow-hidden rounded-xl border border-[#E5D3A1] bg-black shadow-sm">
            <video
              key={stepKey}
              src={STEP_VIDEOS[stepKey]}
              controls
              autoPlay
              playsInline
              preload="metadata"
              aria-label={`${title} video guide`}
              className="max-h-[340px] w-full bg-black object-contain"
            />
          </div>
        )}
      </div>
    );
  };

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path, redirectTo ? { state: { from: redirectTo } } : undefined);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-participate-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E5D3A1] bg-[#FFFDF7] text-[#1F1709] shadow-[0_24px_60px_rgba(15,10,0,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#EFE3C2] bg-gradient-to-r from-[#26124A] via-[#341862] to-[#1D0C3A] px-4 py-3.5 text-white sm:px-6 sm:py-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
              <Sparkles size={12} /> Campaign Guide
            </span>
            <h2
              id="how-to-participate-title"
              className="mt-1 text-base font-extrabold tracking-tight text-white sm:text-xl"
            >
              How to Participate in OXYGOLD.AI Campaigns
            </h2>
            <p className="mt-0.5 text-xs text-white/80 sm:text-[13px]">
              Simple step-by-step guide, payment options, Terms &amp; Conditions and FAQs
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How to Participate modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          className="flex flex-wrap items-center gap-1.5 border-b border-[#EFE3C2] bg-[#FAF3E0] px-4 py-2.5 sm:px-6"
          role="tablist"
          aria-label="Campaign participation guide sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "steps"}
            onClick={() => switchTab("steps")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:text-[13px] ${
              activeTab === "steps"
                ? "bg-[#26124A] text-[#FDE047] shadow-sm"
                : "border border-[#E4D5AE] bg-white text-[#524323] hover:border-[#C59B27]"
            }`}
          >
            <Sparkles size={14} /> Steps to Participate
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "terms"}
            onClick={() => switchTab("terms")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:text-[13px] ${
              activeTab === "terms"
                ? "bg-[#26124A] text-[#FDE047] shadow-sm"
                : "border border-[#E4D5AE] bg-white text-[#524323] hover:border-[#C59B27]"
            }`}
          >
            <ShieldCheck size={14} /> Terms &amp; Conditions
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "faq"}
            onClick={() => switchTab("faq")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition sm:text-[13px] ${
              activeTab === "faq"
                ? "bg-[#26124A] text-[#FDE047] shadow-sm"
                : "border border-[#E4D5AE] bg-white text-[#524323] hover:border-[#C59B27]"
            }`}
          >
            <HelpCircle size={14} /> FAQs
          </button>
        </div>

        {/* Scrollable Body */}
        <div ref={bodyRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {activeTab === "steps" && (
            <>
              {/* Full Walkthrough Video Card (Telugu) */}
              <div className="rounded-xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#26124A] via-[#341862] to-[#1D0C3A] p-3.5 text-white shadow-sm sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/20 text-[#FDE047]">
                      <Video size={18} />
                    </span>
                    <div>
                      <h3 className="text-xs font-extrabold tracking-wide text-[#FDE047] sm:text-sm">
                        Complete Participation Video Guide (Telugu)
                      </h3>
                      <p className="text-[11px] text-white/80 sm:text-xs">
                        Watch the full end-to-end walkthrough or view individual step videos below.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleVideo("full")}
                    aria-expanded={activeVideo === "full"}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FDE047] px-3.5 py-1.5 text-xs font-extrabold text-[#1A1000] shadow-sm transition hover:brightness-105"
                  >
                    {activeVideo === "full" ? (
                      <ChevronUp size={14} />
                    ) : (
                      <Play size={13} className="fill-current" />
                    )}
                    <span>{activeVideo === "full" ? "Hide Full Video" : "Watch Full Video"}</span>
                  </button>
                </div>

                {activeVideo === "full" && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-black">
                    <video
                      src={fullTeluguVideo}
                      controls
                      autoPlay
                      playsInline
                      preload="metadata"
                      aria-label="Complete OXYGOLD.AI campaign participation guide in Telugu"
                      className="max-h-[360px] w-full bg-black object-contain"
                    />
                  </div>
                )}
              </div>

              {/* Steps 1 to 3 */}
              {PARTICIPATION_STEPS.map((step) => {
                const Icon = step.icon;
                const stepKey = step.number as 1 | 2 | 3;
                return (
                  <div
                    key={step.number}
                    className="rounded-xl border border-[#EDE0BE] bg-white p-3.5 shadow-sm sm:p-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26124A] text-xs font-extrabold text-[#FDE047]">
                        {step.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-[15px]">
                          <Icon size={16} className="shrink-0 text-[#8B6914]" />
                          {step.title}
                        </h3>
                        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                          {step.bullets.map((bullet) => (
                            <li key={bullet} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                        {renderStepVideoPlayer(stepKey, step.title)}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Step 4: Choose Your Payment Method */}
              <div className="rounded-xl border border-[#EDE0BE] bg-white p-3.5 shadow-sm sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26124A] text-xs font-extrabold text-[#FDE047]">
                    4
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-[15px]">
                      <CreditCard size={16} className="shrink-0 text-[#8B6914]" />
                      Choose Your Payment Method
                    </h3>
                    <p className="mt-1 text-xs text-[#6B5B3E] sm:text-[13px]">
                      You can pay using either of these options:
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#6B4C00] sm:text-[13px]">
                            <CreditCard size={15} className="text-amber-700" /> Online Payment
                          </span>
                          <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-950">
                            2% Additional Fee
                          </span>
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-[#5B4717]">
                          <li>• Pay using UPI, Debit/Credit Card or Net Banking.</li>
                          <li>• An additional 2% payment fee applies.</li>
                        </ul>
                      </div>

                      <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 sm:text-[13px]">
                            <Wallet size={15} className="text-emerald-700" /> OXYGOLD.AI Wallet
                          </span>
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">
                            0% Additional Fee
                          </span>
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-emerald-950">
                          <li>• Pay directly using your OXYGOLD.AI Wallet balance.</li>
                          <li>• No additional payment fee!</li>
                          <li>• If your balance is insufficient, simply add money to your wallet.</li>
                        </ul>
                      </div>
                    </div>
                    {renderStepVideoPlayer(4, "Choose Your Payment Method")}
                  </div>
                </div>
              </div>

              {/* Step 5: Add Money to Your OxyGold Wallet */}
              <div className="rounded-xl border border-[#EDE0BE] bg-white p-3.5 shadow-sm sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26124A] text-xs font-extrabold text-[#FDE047]">
                    5
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-[15px]">
                      <Landmark size={16} className="shrink-0 text-[#8B6914]" />
                      Add Money to Your OXYGOLD.AI Wallet
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>
                          Transfer money using <strong>IMPS, RTGS, NEFT or UPI</strong> to the bank
                          account provided in the app.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>
                          Open <strong>Profile → Wallet → Add Money by Bank Transfer</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>Enter the amount, transaction date and UTR number.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>Upload your payment receipt or screenshot and submit for verification.</span>
                      </li>
                    </ul>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                        <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                        <div>
                          <strong>Approved:</strong> Money will be credited to your wallet.
                        </div>
                      </div>
                      <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-950">
                        <XCircle size={15} className="mt-0.5 shrink-0 text-rose-600" />
                        <div>
                          <strong>Rejected:</strong> You&apos;ll see the reason and can submit the
                          correct details again.
                        </div>
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs font-semibold text-[#5C4917] sm:text-[13px]">
                      Once your wallet is credited, return to your cart and complete your purchase
                      without additional payment fees.
                    </p>
                    {renderStepVideoPlayer(5, "Add Money to Your OXYGOLD.AI Wallet")}
                  </div>
                </div>
              </div>

              {/* Step 6: Track Your Order & Rewards */}
              <div className="rounded-xl border border-[#EDE0BE] bg-white p-3.5 shadow-sm sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26124A] text-xs font-extrabold text-[#FDE047]">
                    6
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-[15px]">
                      <Gift size={16} className="shrink-0 text-[#8B6914]" />
                      Track Your Order &amp; Rewards
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>
                          Visit <strong>Profile → Orders</strong> to track your purchase and
                          delivery status.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>
                          Visit <strong>Campaigns</strong> to check your qualification and Lucky Draw
                          results.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B27]" />
                        <span>
                          If you win, visit <strong>Profile → Rewards</strong> to view and claim
                          your prize.
                        </span>
                      </li>
                    </ul>
                    {renderStepVideoPlayer(6, "Track Your Order & Rewards")}
                  </div>
                </div>
              </div>

              {/* How the Lucky Draw Works */}
              <div className="rounded-xl border border-[#D4AF37]/60 bg-gradient-to-br from-[#26124A]/[0.04] to-[#FEF8E7] p-3.5 shadow-sm sm:p-4">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-[15px]">
                  <Trophy size={16} className="shrink-0 text-[#8B6914]" />
                  How the Lucky Draw Works
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B6914]" />
                    <span>
                      <strong>Purchase Window:</strong> Every draw covers qualifying purchases made
                      within that draw&apos;s window at or above the campaign minimum weight.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B6914]" />
                    <span>
                      <strong>1 Entry Per Draw:</strong> Multiple purchases in the same draw window
                      count as 1 entry. Orders placed after a draw count toward the next draw.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B6914]" />
                    <span>
                      <strong>Live Winner Selection:</strong> Winners are picked at random from
                      eligible buyers and revealed on the Lucky Draw wheel at the scheduled time.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8B6914]" />
                    <span>
                      <strong>Free Insured Delivery:</strong> Winners can claim prizes in{" "}
                      <strong>Profile → Rewards</strong> with free insured delivery (4–14 days) or
                      Self-Pickup where offered.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Quick Reminder */}
              <div className="rounded-xl border border-[#E5C158] bg-[#FEF8E7] p-3.5 sm:p-4">
                <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#7A5600] sm:text-[13px]">
                  <Lightbulb size={16} className="shrink-0 text-[#B47D00]" />A Quick Reminder
                </h4>
                <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs font-medium text-[#5A4310] sm:grid-cols-2 sm:text-[13px]">
                  <li>• Online Payment: 2% additional fee.</li>
                  <li>• OXYGOLD.AI Wallet: 0% additional fee.</li>
                  <li>• Always enter the correct UTR number when adding money.</li>
                  <li>• Wallet transfers must be verified before the balance is credited.</li>
                </ul>
              </div>

              {/* Quick Links to T&C and FAQs */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EDE0BE] bg-[#FAF3E0]/70 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[#5C4B28]">
                  Want full rules &amp; answers before entering?
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchTab("terms")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D8C48E] bg-white px-2.5 py-1 font-bold text-[#6B4C00] transition hover:border-[#8B6914]"
                  >
                    <ShieldCheck size={13} /> Terms &amp; Conditions
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab("faq")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D8C48E] bg-white px-2.5 py-1 font-bold text-[#6B4C00] transition hover:border-[#8B6914]"
                  >
                    <HelpCircle size={13} /> FAQs
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === "terms" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#EDE0BE] bg-white p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#1F1709] sm:text-base">
                  <ShieldCheck size={17} className="text-[#8B6914]" /> Terms &amp; Conditions
                </h3>
                <ol className="space-y-2.5 text-xs leading-relaxed text-[#3F3523] sm:text-[13px]">
                  {CAMPAIGN_TERMS.map((term, idx) => (
                    <li key={term.title} className="flex items-start gap-2">
                      <span className="min-w-[1.25rem] font-extrabold text-[#8B6914]">
                        {idx + 1}.
                      </span>
                      <div>
                        <strong className="text-[#1F1709]">{term.title}</strong> {term.body}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-[#EDE0BE] bg-[#FAF3E0]/70 p-4 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                <h4 className="mb-1.5 flex items-center gap-2 font-extrabold text-[#1F1709]">
                  <Building2 size={15} className="text-[#8B6914]" /> Seller details
                </h4>
                <p>
                  Sold by <strong>OXYIDEAS PARTNERS LLP</strong> (LLPIN AAV-1272), operating the
                  OXYGOLD platform. GSTIN: <strong>36AAHFO2441C1ZN</strong>. Principal place of
                  business: Ground Floor, Block C, CC-03, Indu Fortune Fields – The Annexe, KPHB
                  13th Phase Road, Hyderabad, Rangareddy, Telangana 500085.
                </p>
              </div>
            </div>
          )}

          {activeTab === "faq" && (
            <div className="space-y-2.5">
              {CAMPAIGN_FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.question}
                    className={`rounded-xl border bg-white transition ${
                      isOpen ? "border-[#C59B27] shadow-sm" : "border-[#EDE0BE]"
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-extrabold text-[#1F1709] sm:text-[14px]"
                    >
                      <span>{item.question}</span>
                      {isOpen ? (
                        <ChevronUp size={16} className="shrink-0 text-[#8B6914]" />
                      ) : (
                        <ChevronDown size={16} className="shrink-0 text-[#8B6914]" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="border-t border-[#F4EAD0] px-4 py-3 text-xs leading-relaxed text-[#4A3F2B] sm:text-[13px]">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Bottom Footer with Login / Register Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EFE3C2] bg-[#FAF3E0] px-4 py-3 sm:px-6">
          <p className="text-xs font-semibold text-[#5C4B28]">
            {isLoggedIn
              ? "Ready to join a live campaign and win?"
              : "New or existing customer? Sign in to participate."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => handleNavigate("/physical-gold/campaigns")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B6914] to-[#B8860B] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 sm:text-[13px]"
              >
                Explore Campaigns <ArrowRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNavigate("/login")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#8B6914] bg-white px-4 py-2 text-xs font-extrabold text-[#6B4C00] transition hover:bg-[#FEF8E6] sm:text-[13px]"
                >
                  <LogIn size={14} /> Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate("/register")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#26124A] to-[#43207C] px-4 py-2 text-xs font-extrabold text-[#FDE047] shadow-sm transition hover:brightness-110 sm:text-[13px]"
                >
                  <UserPlus size={14} /> Register Now
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
