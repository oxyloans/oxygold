import { claimEntryNotice, confirmedCampaign } from "./campaignEntryNotice";
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { analytics } from "../analytics";
import { readConfirmedPurchase, physicalEvent } from "../analytics/physicalGold";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, XCircle, Clock, Package, ShoppingBag, ArrowLeft, PartyPopper, Sparkles } from "lucide-react";
import {
    paymentWebhook,
    generateInvoice,
    getInvoicePdfUrl,
    getInvoicePreviewUrl,
    downloadInvoiceFromResponse,
    viewOrder,
    type CampaignEligibility,
} from "./physicalGoldService";
import { useCart } from "./CartContext";
import {
    clearCampaignCheckoutContext,
    clearLastCampaignOrder,
    getLastCampaignOrder,
} from "./campaignCheckoutContext";
import { CampaignEntryMint, type CampaignEntryMintProps } from "./CampaignEntryMint";
import { NaturalFireworks } from "./NaturalFireworks";
import PhysicalGoldHeader from "./components/Header";
import { useCampaignVisibility } from "./useCampaignVisibility";

const PaymentStatusPage: React.FC = () => {
    const navigate = useNavigate();
    const reducedMotion = useReducedMotion();
    const [searchParams] = useSearchParams();
    const [status, setStatus] = useState<"SUCCESS" | "FAILED" | "PENDING" | "LOADING">("LOADING");
    const [orderNumber, setOrderNumber] = useState<string | null>(null);
    const [campaignOrder, setCampaignOrder] = useState<CampaignEntryMintProps["order"] | null>(null);
    const [campaignEligibility, setCampaignEligibility] = useState<CampaignEligibility | null>(null);
    const { clearCart } = useCart();
    const { campaignsVisible } = useCampaignVisibility();

    const isLuckyDrawEligible = campaignEligibility?.status === "ELIGIBLE";

    const orderId = searchParams.get("order_id");
    const internalId = searchParams.get("internal_id");
    const urlOrderNumber = searchParams.get("order_number");

    useEffect(() => {
        if (!orderId) {
            setStatus("FAILED");
            return;
        }

        let cancelled = false;
        const handleVerify = async () => {
            try {
                const webhookRes = await paymentWebhook(orderId);
                if (cancelled) return;
                const paymentStatus = webhookRes?.status; // "SUCCESS" | "PENDING" | "FAILED"

                if (paymentStatus === "SUCCESS") {
                    const generationId = internalId || orderId;
                    try {
                        await generateInvoice(generationId);
                        if (urlOrderNumber) setOrderNumber(urlOrderNumber);
                    } catch (invoiceErr) {
                        console.error("Invoice generation failed:", invoiceErr);
                    }
                    if (cancelled) return;
                    clearCart();
                    setCampaignOrder(null);
                    setCampaignEligibility(null);
                    clearCampaignCheckoutContext();
                    setStatus("SUCCESS");
                    void readConfirmedPurchase(viewOrder, generationId, {
                        paymentType: 'CASHFREE',
                        campaignId: getLastCampaignOrder()?.orderId === String(generationId) ? getLastCampaignOrder()?.campaignId : undefined,
                    });

                    if (!campaignsVisible) return;
                    const entry = await confirmedCampaign(generationId, viewOrder, undefined, () => cancelled);
                    if (cancelled || !entry || entry.status === "ALREADY_ELIGIBLE") return;
                    if (entry.status === "ELIGIBLE") {
                        if (!entry.campaignId || !entry.drawId || !claimEntryNotice(generationId, entry)) return;
                        physicalEvent('campaign_entry_confirmed', [], { campaign_id: entry.campaignId, draw_id: entry.drawId });
                        const saved = getLastCampaignOrder();
                        setCampaignOrder({
                            campaignId: entry.campaignId,
                            campaignName: entry.campaignName,
                            drawId: entry.drawId,
                            minimumWeightGrams: saved?.orderId === String(generationId) &&
                                saved.campaignId === entry.campaignId ? saved.minimumWeightGrams : undefined,
                        });
                    }
                    setCampaignEligibility(entry);
                } else if (paymentStatus === "PENDING") {
                    clearCampaignCheckoutContext();
                    setStatus("PENDING");
                    physicalEvent("payment_pending", [], { payment_type: "CASHFREE" });
                } else {
                    clearCampaignCheckoutContext();
                    clearLastCampaignOrder();
                    setStatus("FAILED");
                    analytics.trackPaymentFailure(String(orderId), 0, paymentStatus || "payment_failed", "physical_gold");
                }
            } catch (err) {
                console.error("Payment verification failed:", err);
                setStatus("FAILED");
                analytics.trackPaymentFailure(String(orderId), 0, "verification_error", "physical_gold");
            }
        };

        handleVerify();
        return () => { cancelled = true; };
    }, [orderId, clearCart, internalId, urlOrderNumber]);

    const handleDownloadInvoice = async () => {
        if (!orderNumber) return;
        try {
            const res = await getInvoicePdfUrl(orderNumber);
            await downloadInvoiceFromResponse(res);
            analytics.trackFileDownload(`invoice_${orderNumber}.pdf`, 'pdf', 'payment_status');
        } catch (err) {
            console.error(err);
        }
    };

    const handlePreviewInvoice = async () => {
        if (!orderNumber) return;
        try {
            const res = await getInvoicePreviewUrl(orderNumber);
            const blob = await (res as any).blob();
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank');
        } catch (err) {
            console.error(err);
        }
    };

    return (
        <div className="min-h-screen bg-[#FDFCFB] flex flex-col items-center justify-center p-4 font-sans text-[#1A1A1A]">
            {status === "SUCCESS" && isLuckyDrawEligible && !reducedMotion && (
                <NaturalFireworks variant="screen" />
            )}

            <div className="absolute top-0 left-0 w-full z-30">
                <PhysicalGoldHeader />
            </div>

            <main className="w-full max-w-lg mt-36 relative z-10">
                <div className="relative overflow-hidden rounded-[32px] border border-[#E8E0D5] bg-white p-8 sm:p-12 shadow-[0_20px_50px_rgba(139,105,20,0.1)] text-center transition-all duration-500 hover:shadow-[0_20px_60px_rgba(139,105,20,0.15)]">

                    {/* Background Decorative Element */}
                    <div className="absolute -top-24 -right-24 h-48 w-48 rounded-full bg-[#F5EDD6]/30 blur-3xl" />
                    <div className="absolute -bottom-24 -left-24 h-48 w-48 rounded-full bg-[#8B6914]/5 blur-3xl" />

                    {status === "LOADING" && (
                        <div className="relative space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-[#FDFCFB] border border-[#F5EDD6] shadow-inner">
                                <Clock className="h-10 w-10 text-[#8B6914] animate-spin-slow" />
                            </div>
                            <div className="space-y-3">
                                <h2 className="text-2xl font-bold tracking-tight text-[#1A1A1A]">Verifying Payment</h2>
                                <p className="text-[14px] text-[#8A8A8A] font-medium max-w-[280px] mx-auto leading-relaxed">
                                    We're confirming your transaction with our payment partner. This usually takes just a few seconds.
                                </p>
                            </div>
                            <div className="flex justify-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#8B6914] animate-bounce" style={{ animationDelay: '0ms' }} />
                                <span className="h-1.5 w-1.5 rounded-full bg-[#8B6914] animate-bounce" style={{ animationDelay: '200ms' }} />
                                <span className="h-1.5 w-1.5 rounded-full bg-[#8B6914] animate-bounce" style={{ animationDelay: '400ms' }} />
                            </div>
                        </div>
                    )}

                    {status === "PENDING" && (
                        <div className="relative space-y-8 animate-in fade-in zoom-in duration-700">
                            <div className="mx-auto h-28 w-28 flex items-center justify-center rounded-[32px] bg-amber-50 border border-amber-500/20 shadow-sm">
                                <Clock className="h-14 w-14 text-amber-500" strokeWidth={1.5} />
                            </div>

                            <div className="space-y-3">
                                <h2 className="text-3xl font-bold tracking-tight text-[#1A1A1A]">Payment Pending</h2>
                                <p className="text-[15px] text-[#6B6B6B] leading-relaxed">
                                    Your payment is still being processed. Please check back after a few minutes or contact support if this persists.
                                </p>
                            </div>

                            <div className="bg-[#FDFCFB] border border-[#F5EDD6] rounded-2xl p-5 space-y-2">
                                <p className="text-[11px] font-bold text-[#8A8A8A] uppercase tracking-[0.15em]">Transaction Details</p>
                                <div className="flex justify-between items-center text-[13px]">
                                    <span className="text-[#8A8A8A]">Status</span>
                                    <span className="font-semibold text-amber-500">Pending</span>
                                </div>
                                <div className="flex justify-between items-center text-[13px]">
                                    <span className="text-[#8A8A8A]">Order ID</span>
                                    <span className="font-semibold text-[#1A1A1A]">#{urlOrderNumber || orderId}</span>
                                </div>
                            </div>

                            <div className="pt-2 space-y-3">
                                <button
                                    onClick={() => navigate("/physical-gold/profile?tab=orders")}
                                    className="cursor-pointer w-full flex items-center justify-center gap-2.5 rounded-2xl bg-[#1A1200] px-6 py-4 text-sm font-semibold text-white shadow-xl shadow-black/10 transition hover:bg-[#2A1E00] active:scale-[0.98]"
                                >
                                    <Package className="h-4 w-4" />
                                    Check Order Status
                                </button>
                                <button
                                    onClick={() => navigate("/physical-gold")}
                                    className="cursor-pointer w-full flex items-center justify-center gap-2.5 rounded-2xl border border-[#E8E0D5] bg-white px-6 py-4 text-sm font-semibold text-[#1A1A1A] transition hover:bg-[#FDFCFB] hover:border-[#8B6914]/30"
                                >
                                    <ShoppingBag className="h-4 w-4 text-[#8B6914]" />
                                    Return to Store
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "SUCCESS" && (
                        <div className="relative space-y-8 animate-in fade-in zoom-in duration-700">
                            <div className="mx-auto relative h-28 w-28">
                                <div className="absolute inset-0 rounded-full bg-emerald-500/10 animate-ping duration-[2000ms]" />
                                <div className="relative flex h-28 w-28 items-center justify-center rounded-[32px] bg-emerald-50 border border-emerald-500/20 shadow-sm">
                                    <CheckCircle2 className="h-14 w-14 text-emerald-500" strokeWidth={1.5} />
                                </div>
                            </div>

                            <div className="space-y-3">
                                <h2 className="text-3xl font-bold tracking-tight text-[#1A1A1A]">Payment Successful</h2>
                                <p className="text-[15px] text-[#6B6B6B] leading-relaxed">
                                    Your order <span className="text-[#8B6914] font-semibold">#{orderNumber || orderId}</span> has been successfully placed and is being processed.
                                </p>
                            </div>

                            <div className="bg-[#FDFCFB] border border-[#F5EDD6] rounded-2xl p-5 space-y-4">
                                <p className="text-[11px] font-bold text-[#8A8A8A] uppercase tracking-[0.15em]">Transaction Details</p>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center text-[13px]">
                                        <span className="text-[#8A8A8A]">Status</span>
                                        <span className="font-semibold text-emerald-600">Paid</span>
                                    </div>
                                </div>
                            </div>

                            {campaignsVisible && isLuckyDrawEligible && campaignEligibility && (() => {
                                const name = campaignEligibility.campaignName.trim();
                                const headline = /lucky\s*draw/i.test(name)
                                    ? `You're in the ${name}!`
                                    : `You're in the ${name} lucky draw!`;
                                return (
                                    <motion.div
                                        initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{ duration: reducedMotion ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}
                                        className="relative overflow-hidden rounded-2xl border-2 border-[#D4AF37]/85 bg-gradient-to-br from-[#0F0B03] via-[#1C1507] to-[#08241C] px-5 py-6 text-left text-white shadow-[0_16px_38px_rgba(140,95,12,0.3)]"
                                    >
                                        {/* Natural physics-based fireworks inside the card */}
                                        {!reducedMotion && <NaturalFireworks variant="card" />}

                                        {/* Soft ambient glow & subtle gold shimmer sweep */}
                                        <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#F5D36C]/20 blur-2xl" />
                                        {!reducedMotion && (
                                            <motion.span
                                                aria-hidden="true"
                                                className="pointer-events-none absolute inset-y-0 left-0 w-1/3"
                                                style={{
                                                    background:
                                                        "linear-gradient(90deg, transparent, rgba(245,211,108,0.14), transparent)",
                                                    transform: "skewX(-18deg)",
                                                }}
                                                initial={{ x: "-130%" }}
                                                animate={{ x: "420%" }}
                                                transition={{
                                                    duration: 1.6,
                                                    delay: 0.35,
                                                    repeat: Infinity,
                                                    repeatDelay: 3.4,
                                                    ease: "easeInOut",
                                                }}
                                            />
                                        )}

                                        {/* Subtle dark scrim so text stays crystal clear over fireworks */}
                                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0F0B03]/68 via-[#0F0B03]/38 to-transparent" />

                                        <div className="relative z-10 flex items-start gap-3.5">
                                            <motion.div
                                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#D97706] text-[#1A1200] shadow-[0_4px_18px_rgba(245,158,11,0.55)]"
                                                animate={
                                                    reducedMotion
                                                        ? undefined
                                                        : {
                                                              scale: [1, 1.08, 1],
                                                              rotate: [0, -6, 6, 0],
                                                          }
                                                }
                                                transition={{
                                                    duration: 2.2,
                                                    repeat: Infinity,
                                                    repeatDelay: 1.8,
                                                    ease: "easeInOut",
                                                }}
                                            >
                                                <PartyPopper className="h-5 w-5" />
                                            </motion.div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[15.5px] font-bold leading-snug text-[#FFFBEB] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] break-words">
                                                    {headline}
                                                </p>
                                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#86EFAC] drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                                                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                                    Your entry is confirmed for Draw ID {campaignEligibility.drawId}.
                                                </p>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })()}

                            {campaignsVisible && campaignEligibility?.status === "IN_PROGRESS" && (
                                <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                                    Your eligible items count toward {campaignEligibility.campaignName}.
                                    Reach the minimum weight before this draw closes to qualify.
                                </p>
                            )}
                            {campaignsVisible && campaignEligibility?.status === "PENDING_PAYMENT" && (
                                <p role="status">Your draw entry is being confirmed â€” just finishing payment verification.</p>
                            )}
                            {campaignsVisible && campaignOrder && (
                                <CampaignEntryMint
                                    order={campaignOrder}
                                    onViewDraw={(cid, drawId) => {
                                        clearLastCampaignOrder();
                                        navigate(
                                            `/physical-gold/campaigns/${cid}?view=draw${drawId ? `&drawId=${drawId}` : ""}`,
                                        );
                                    }}
                                    onShopMore={(cid) => {
                                        clearLastCampaignOrder();
                                        navigate(`/physical-gold/campaigns/${cid}?view=details`);
                                    }}
                                />
                            )}

                            <div className="pt-2 space-y-3">
                                <button
                                    onClick={() => navigate("/physical-gold/profile?tab=orders")}
                                    className="cursor-pointer w-full group flex items-center justify-center gap-2.5 rounded-2xl bg-[#1A1200] px-6 py-4 text-sm font-semibold text-white shadow-xl shadow-black/10 transition hover:bg-[#2A1E00] active:scale-[0.98]"
                                >
                                    <Package className="h-4 w-4" />
                                    Track Your Order
                                </button>
                                <button
                                    onClick={() => navigate("/physical-gold")}
                                    className="cursor-pointer w-full flex items-center justify-center gap-2.5 rounded-2xl border border-[#E8E0D5] bg-white px-6 py-4 text-sm font-semibold text-[#1A1A1A] transition hover:bg-[#FDFCFB] hover:border-[#8B6914]/30"
                                >
                                    <ShoppingBag className="h-4 w-4 text-[#8B6914]" />
                                    Continue Shopping
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "FAILED" && (
                        <div className="relative space-y-8 animate-in fade-in zoom-in duration-700">
                            <div className="mx-auto h-28 w-28 flex items-center justify-center rounded-[32px] bg-rose-50 border border-rose-500/20 shadow-sm">
                                <XCircle className="h-14 w-14 text-rose-500" strokeWidth={1.5} />
                            </div>

                            <div className="space-y-3">
                                <h2 className="text-3xl font-bold tracking-tight text-[#1A1A1A]">Payment Failed</h2>
                                <p className="text-[15px] text-[#6B6B6B] leading-relaxed">
                                    We couldn't process your payment. Don't worry, if any amount was debited, it will be refunded within 3-5 business days.
                                </p>
                            </div>

                            <div className="pt-4 space-y-3">
                                <button
                                    onClick={() => navigate("/physical-gold/cart")}
                                    className="cursor-pointer w-full flex items-center justify-center gap-2.5 rounded-2xl bg-[#8B6914] px-6 py-4 text-sm font-bold text-white shadow-xl shadow-[#8B6914]/20 transition hover:bg-[#7A5C10] active:scale-[0.98]"
                                >
                                    Retry Payment
                                </button>
                                <button
                                    onClick={() => navigate("/physical-gold")}
                                    className="cursor-pointer w-full flex items-center justify-center gap-2.5 rounded-2xl border border-[#E8E0D5] bg-white px-6 py-4 text-sm font-semibold text-[#8A8A8A] transition hover:bg-[#FDFCFB]"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    Return to Store
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="mt-12 text-center">
                    <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#BEB5AA]">
                        <span className="h-px w-8 bg-[#E8E0D5]" />
                        Secure Checkout & Encrypted Payment
                        <span className="h-px w-8 bg-[#E8E0D5]" />
                    </div>
                </div>
            </main>

            <style>{`
                @keyframes spin-slow {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                .animate-spin-slow {
                    animation: spin-slow 3s linear infinite;
                }
            `}</style>
        </div>
    );
};

export default PaymentStatusPage;
