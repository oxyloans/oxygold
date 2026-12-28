import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Coins,
  Boxes,
  Sparkles,
  Lock,
  ShieldCheck,
  CalendarDays,
  Truck,
  Wallet,
  Landmark,
  Scale,
} from "lucide-react";
import heroImage from "../assets/hero.webp";
import LandingHeader from "../pages/LandingpageHeader";
import SectionHeader from "./ui/SectionHeader";
import ModuleCard from "./ui/ModuleCard";
import GoldRatesTickerStrip from "./ui/GoldRatesTickerStrip";
import GoldProductsLanding from "./GoldProductsLanding";
import OxyGoldFooter from "./OxyGoldFooter";

const GoldRatesDashboard = lazy(() => import("./GoldRatesDashboard"));
const AIBookSection = lazy(() => import("./AIBookSection"));
const DesignGoldOrnaments = lazy(() => import("./DesignGoldOrnaments"));
const IBJAPartnerSection = lazy(() => import("./Ibjapage"));
const OxyEcosystem = lazy(() => import("./OxyPlatforms"));
const TrackTrace = lazy(() => import("./TracknTrace"));
const OurTeam = lazy(() => import("./OurTeam"));
const LeaseGold = lazy(() => import("./LeaseGold"));

function LazySection({
  children,
  minHeight = 280,
}: {
  children: ReactNode;
  minHeight?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={containerRef} style={visible ? undefined : { minHeight }}>
      {visible ? (
        <Suspense fallback={<div style={{ minHeight }} />}>{children}</Suspense>
      ) : null}
    </div>
  );
}

type AssetMap = {
  logo: string;
  heroPoster: string;
  personCutout: string;
  partnerLogos: string[];
};

type Props = {
  assets?: Partial<AssetMap>;
};

const BRAND = {
  purple: {
    primary: "#5B2EFF",
    deepBg: "#2B0A59",
    luxuryDark: "#3D0B7A",
    soft: "#8A5BFF",
    lightUI: "#EDE7FF",
  },
  gold: {
    primary: "#D4AF37",
    dark: "#B8962E",
    bright: "#F5D36C",
    softBg: "#FFF6D8",
    rich: "#C9A227",
  },
};

const DEFAULT_ASSETS: AssetMap = {
  logo: "/assets/oxygold-logo.png",
  heroPoster: heroImage,
  personCutout: "/assets/person.png",
  partnerLogos: [
    "/assets/brand-1.png",
    "/assets/brand-2.png",
    "/assets/brand-3.png",
    "/assets/brand-4.png",
  ],
};

const provideCards = [
  {
    title: "FRACTIONAL DIGITAL GOLD",
    desc: "Start small. Grow securely with transparent pricing.",
    icon: <Wallet className="h-5 w-5 sm:h-6 sm:w-6" />,
    hoverBorder: "hover:border-[#D4AF37]/50",
    iconBg: "from-[#D4AF37]/20 to-[#D4AF37]/5 text-[#F5D36C] border-[#D4AF37]/40",
  },
  {
    title: "AI-DRIVEN TRUST LAYER",
    desc: "Track & trace readiness, audit-friendly records, compliance focus.",
    icon: <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />,
    hoverBorder: "hover:border-[#8A5BFF]/50",
    iconBg: "from-[#8A5BFF]/20 to-[#8A5BFF]/5 text-[#A78BFA] border-[#8A5BFF]/40",
  },
  {
    title: "SECURE VAULTING",
    desc: "Vault-grade security aligned with wealth authority.",
    icon: <Lock className="h-5 w-5 sm:h-6 sm:w-6" />,
    hoverBorder: "hover:border-[#D4AF37]/50",
    iconBg: "from-[#D4AF37]/20 to-[#D4AF37]/5 text-[#F5D36C] border-[#D4AF37]/40",
  },
  {
    title: "INSTANT LIQUIDITY",
    desc: "Buy/Sell anytime with smooth settlement flow.",
    icon: <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />,
    hoverBorder: "hover:border-emerald-400/50",
    iconBg: "from-emerald-400/20 to-emerald-400/5 text-emerald-400 border-emerald-400/40",
  },
];

const modules8 = [
  {
    title: "DIGITAL GOLD",
    subtitle: "Buy • Sell • Store",
    icon: Coins,
    tag: "NEW",
  },
  {
    title: "GOLD SIP",
    subtitle: "Systematic investing",
    icon: Boxes,
    tag: "NEW",
  },
  {
    title: "INSURED VAULTING",
    subtitle: "Vault protection & custody",
    icon: ShieldCheck,
    tag: "NEW",
  },
  {
    title: "GOLD SAVINGS",
    subtitle: "Goal-based saving plans",
    icon: CalendarDays,
    tag: "NEW",
  },
  {
    title: "GOLD LOGISTICS",
    subtitle: "Secure movement",
    icon: Truck,
    tag: "NEW",
  },
  {
    title: "GOLD GIFTING",
    subtitle: "Digital & physical gold gifts",
    icon: Wallet,
    tag: "NEW",
  },
  {
    title: "HALLMARKED JEWELLERY",
    subtitle: "22K BIS certified ornaments",
    icon: Landmark,
    tag: "NEW",
  },
  {
    title: "BUY PURE GOLD",
    subtitle: "999+ purity",
    icon: Scale,
    tag: "NEW",
  },
];

export default function OxyGoldLandingPage({ assets }: Props) {
  const A = { ...DEFAULT_ASSETS, ...(assets || {}) };

  return (
    <div
      id="top"
      className="min-h-screen w-full overflow-x-hidden bg-[#0B021D] font-poppins text-white"
      style={{
        backgroundColor: "#0B021D",
        background:
          "linear-gradient(180deg, #2B0A59 0%, #1B063D 50%, #0B021D 100%)",
      }}
    >
      {/* Header */}
      <LandingHeader offsetPx={112} />

      {/* Gold Rates Ticker */}
      <GoldRatesTickerStrip fixed top={72} height={40} />

      {/* Main Content */}
      <main className="relative z-10 space-y-10 sm:space-y-14 lg:space-y-20">

        {/* Gold Jewellery Products */}
        <section
          id="gold-products"
          className="scroll-mt-28"
        >
          <GoldProductsLanding />
        </section>

        {/* Buy Gold Coins */}
        {/* <section
          id="buy-coins"
          className="scroll-mt-28"
        >
          <BuyGoldCoins />
        </section> */}

        {/* Main Container */}
        <div className="mx-auto w-full max-w-8xl sm:px-4 px-2">

          <div className="space-y-10 sm:space-y-14 lg:space-y-20">

            {/* HERO */}
            <section
              id="hero"
              className="
                relative
                grid
                items-center
                gap-8
                overflow-hidden
                rounded-2xl
                border
                border-white/10
                bg-white/[0.035]
                px-4
                py-8
                sm:gap-10
                sm:rounded-3xl
                sm:px-8
                sm:py-12
                lg:grid-cols-2
                lg:gap-14
                lg:px-12
                lg:py-16
              "
            >

              {/* LEFT CONTENT */}
              <div className="px-2 pt-0 text-center sm:px-0 lg:text-left">

                <h1
                  className="
                    font-playfair
                    text-2xl
                    font-extrabold
                    leading-[1.15]
                    sm:text-3xl
                    md:text-4xl
                    lg:text-5xl
                    sm:leading-tight
                  "
                >
                  Powering the Future of{" "}

                  <span className="inline-block">
                    Gold Intell

                    <span
                      className="bg-clip-text text-transparent"
                      style={{
                        backgroundImage: `linear-gradient(
                          90deg,
                          ${BRAND.gold.bright},
                          ${BRAND.gold.primary}
                        )`,
                      }}
                    >
                      AI
                    </span>

                    gence
                  </span>
                </h1>

                <p
                  className="
                    mx-auto
                    mt-4
                    max-w-xl
                    text-sm
                    leading-relaxed
                    text-white/85
                    sm:text-base
                    lg:mx-0
                    lg:text-lg
                  "
                >
                  OXYGOLD.AI is engineering a next-generation gold ecosystem
                  where benchmark pricing, compliance frameworks, and AI
                  intelligence converge to modernize how gold is owned,
                  validated, and scaled.
                </p>

                <p
                  className="
                    mx-auto
                    mt-3
                    max-w-xl
                    text-sm
                    leading-relaxed
                    text-white/65
                    sm:text-base
                    lg:mx-0
                  "
                >
                  We are building the foundational infrastructure layer
                  powering trust in the modern gold economy.
                </p>

                {/* Leadership */}
                <div className="mx-auto mt-6 max-w-xl sm:mt-8 lg:mx-0">

                  {/* Clean Heading - No Decorative Lines */}
                  <div className="mb-4 text-center lg:text-left">
                    <p
                      className="
                        text-sm
                        font-medium
                        tracking-[0.25em]
                        text-white/60
                        sm:text-base
                      "
                    >
                      CO-FOUNDERS
                    </p>
                  </div>

                  {/* Founder Cards */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">

                    {/* Founder 1 */}
                    <div
                      className="
                        flex
                        items-center
                        justify-center
                        gap-2
                        rounded-xl
                        border
                        border-white/10
                        bg-white/[0.045]
                        px-3
                        py-3
                        text-center
                        text-xs
                        text-white/90
                        transition
                        duration-200
                        hover:border-white/20
                        hover:bg-white/[0.065]
                        sm:px-4
                        sm:text-sm
                        lg:justify-start
                        lg:text-left
                        lg:text-base
                      "
                    >
                      <span
                        className="
                          h-2
                          w-2
                          shrink-0
                          rounded-full
                          bg-yellow-400
                        "
                      />

                      <div className="leading-snug">
                        <p className="font-medium">
                          Radhakrishna Thatavarti
                        </p>

                        <p
                          className="
                            text-[11px]
                            text-white/60
                            sm:text-xs
                            lg:text-sm
                          "
                        >
                          Co-Founder & CEO
                        </p>
                      </div>
                    </div>

                    {/* Founder 2 */}
                    <div
                      className="
                        flex
                        items-center
                        justify-center
                        gap-2
                        rounded-xl
                        border
                        border-white/10
                        bg-white/[0.045]
                        px-3
                        py-3
                        text-center
                        text-xs
                        text-white/90
                        transition
                        duration-200
                        hover:border-white/20
                        hover:bg-white/[0.065]
                        sm:px-4
                        sm:text-sm
                        lg:justify-start
                        lg:text-left
                        lg:text-base
                      "
                    >
                      <span
                        className="
                          h-2
                          w-2
                          shrink-0
                          rounded-full
                          bg-yellow-400
                        "
                      />

                      <div className="leading-snug">
                        <p className="font-medium">
                          Ramadevi Thatavarti
                        </p>

                        <p
                          className="
                            text-[11px]
                            text-white/60
                            sm:text-xs
                            lg:text-sm
                          "
                        >
                          Co-Founder & CTO
                        </p>
                      </div>
                    </div>

                  </div>
                </div>
              </div>

              {/* RIGHT - HERO IMAGE */}
              <div className="flex justify-center pt-0 lg:justify-end">
                <img
                  src={A.heroPoster}
                  alt="OXYGOLD.AI Digital Gold and Bullion Ecosystem"
                  width={800}
                  height={631}
                  loading="lazy"
                  decoding="async"
                  className="
                    w-full
                    max-w-sm
                    object-contain
                    sm:max-w-md
                    lg:max-w-xl
                    h-auto
                  "
                  draggable={false}
                />
              </div>

            </section>

            {/* Silver Videos (English & Telugu) */}
            <section id="silver-videos" className="scroll-mt-28">
              <div className="rounded-[28px] border border-white/15 bg-white/[0.04] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-md sm:p-8">
                <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
                      How It Works
                    </span>
                    <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                      How Our Silver Coins Are Made
                    </h2>
                    <p className="mt-1 text-sm text-white/70">
                      Watch our step-by-step guide in English and Telugu
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/40 p-3 sm:p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">English</span>
                      <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        EN
                      </span>
                    </div>
                    <iframe
                      title="How Our Silver Coins Are Made & How to Buy (English)"
                      src="https://drive.google.com/file/d/1HxFEBjI1oJHdSkdMOC3umN70A1Sd3ITk/preview"
                      allow="autoplay; encrypted-media; fullscreen"
                      allowFullScreen
                      loading="lazy"
                      className="aspect-video w-full rounded-xl border-0 bg-black"
                    />
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/40 p-3 sm:p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">Telugu</span>
                      <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        TE
                      </span>
                    </div>
                    <iframe
                      title="How Our Silver Coins Are Made & How to Buy (Telugu)"
                      src="https://drive.google.com/file/d/1bXpd9BahUuKvlFTvwSiLclvCcJn6vzWc/preview"
                      allow="autoplay; encrypted-media; fullscreen"
                      allowFullScreen
                      loading="lazy"
                      className="aspect-video w-full rounded-xl border-0 bg-black"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Track & Trace */}
            <section className="scroll-mt-28">
              <LazySection minHeight={640}>
                <TrackTrace />
              </LazySection>
            </section>

            {/* AI Book */}
            <section
              id="ai-book"
              className="py-0"
            >
              <LazySection minHeight={560}>
                <AIBookSection />
              </LazySection>
            </section>

            {/* Live Gold Rate */}
            <section
              id="live-rate"
              className="py-0"
            >
              <LazySection minHeight={640}>
                <GoldRatesDashboard />
              </LazySection>
            </section>

            {/* IBJA Partner */}
            <section
              id="ibja-partner"
              className="py-0"
            >
              <LazySection minHeight={560}>
                <IBJAPartnerSection />
              </LazySection>
            </section>

            {/* Design Jewellery */}
            <section
              id="design-jewellery"
              className="py-0"
            >
              <LazySection minHeight={560}>
                <DesignGoldOrnaments />
              </LazySection>
            </section>

            {/* Lease Gold */}
            <section
              id="lease-gold"
              className="py-0"
            >
              <LazySection minHeight={640}>
                <LeaseGold />
              </LazySection>
            </section>

            {/* Sell Old Gold CTA */}
            <section
              id="sell-old-gold-confidence"
              className="py-0"
              aria-labelledby="sell-old-gold-confidence-title"
            >
              <div className="relative flex flex-col items-stretch gap-5 overflow-hidden rounded-[26px] border border-white/90 bg-[linear-gradient(110deg,#431293,#6f2bd0_55%,#bf0a85)] px-5 py-5 text-white shadow-[0_18px_38px_rgba(68,20,139,0.20)] sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-7 sm:py-6">
                <div className="min-w-0">
                  <h2
                    id="sell-old-gold-confidence-title"
                    className="text-xl font-black leading-tight tracking-tight text-white sm:text-2xl"
                  >
                    Sell Your Old Gold with Confidence
                  </h2>
                  <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed text-white/85 sm:text-base">
                    Get a clear, guided path to sell old gold at market price or explore bank release options.
                  </p>
                </div>

                <Link
                  to="/sell-your-old-gold"
                  className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-full border border-[#F5D36C] bg-gradient-to-r from-[#F5D36C] to-[#D4AF37] px-5 py-3 text-sm font-black text-[#4B17B9] shadow-[0_10px_20px_rgba(32,8,75,0.18)] transition hover:-translate-y-0.5 hover:from-[#FFF4BF] hover:to-[#F5D36C] hover:shadow-[0_14px_24px_rgba(32,8,75,0.24)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#F5D36C] focus-visible:ring-offset-3 focus-visible:ring-offset-[#6F2BD0] sm:w-auto sm:min-w-[148px]"
                >
                  <span>Explore Gold Solutions</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </section>

            {/* Leadership Team */}
            <section
              id="leadership"
              className="py-0"
            >
              <LazySection minHeight={580}>
                <OurTeam />
              </LazySection>
            </section>

            {/* Main Content Sections */}
            <div className="space-y-10 sm:space-y-14 lg:space-y-20">

              {/* What We Provide */}
              <section
                id="provide"
                className="relative py-4 sm:py-12"
              >
                {/* Background Ambient Glows */}
                <div className="pointer-events-none absolute -top-12 left-1/4 -z-10 h-72 w-72 rounded-full bg-[#5B2EFF]/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-12 right-1/4 -z-10 h-72 w-72 rounded-full bg-[#D4AF37]/15 blur-3xl" />

                <SectionHeader
                  kicker=""
                  title="What We Provide"
                  subtitle="Digital gold + AI-driven trust layer for multiple sectors — designed like a premium bank-grade platform."
                />

                <div
                  className="
                    mt-8
                    grid
                    grid-cols-1
                    gap-4
                    sm:mt-10
                    sm:grid-cols-2
                    sm:gap-5
                    lg:grid-cols-4
                  "
                >
                  {provideCards.map((c) => (
                    <div
                      key={c.title}
                      className={`
                        group
                        relative
                        flex
                        flex-col
                        justify-between
                        overflow-hidden
                        rounded-2xl
                        border
                        border-white/10
                        bg-gradient-to-b
                        from-white/[0.06]
                        to-white/[0.02]
                        p-5
                        sm:p-6
                        backdrop-blur-md
                        transition-all
                        duration-300
                        hover:-translate-y-1.5
                        hover:shadow-[0_12px_32px_rgba(0,0,0,0.35)]
                        ${c.hoverBorder}
                      `}
                    >
                      {/* Top Accent Gradient Line */}
                      <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#D4AF37]/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

                      {/* Content */}
                      <div>
                        {/* Glowing Icon Container */}
                        <div
                          className={`
                            grid
                            h-12
                            w-12
                            place-items-center
                            rounded-xl
                            border
                            bg-gradient-to-br
                            shadow-sm
                            transition-all
                            duration-300
                            group-hover:scale-105
                            ${c.iconBg}
                          `}
                        >
                          {c.icon}
                        </div>

                        {/* Title */}
                        <h3
                          className="
                            mt-4
                            text-sm
                            font-bold
                            tracking-wide
                            text-white
                            transition-colors
                            duration-200
                            group-hover:text-[#F5D36C]
                            sm:text-base
                          "
                        >
                          {c.title}
                        </h3>

                        {/* Description */}
                        <p
                          className="
                            mt-2
                            text-xs
                            leading-relaxed
                            text-white/70
                            sm:text-sm
                          "
                        >
                          {c.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Modules */}
              <section
                id="modules"
                className="py-0 sm:py-6"
              >
                <div
                  className="
                    overflow-hidden
                    rounded-xl
                    border
                    border-white/10
                    bg-white/[0.035]
                    sm:rounded-2xl
                    lg:rounded-[20px]
                  "
                >

                  <div className="px-3 py-4 sm:p-6 lg:p-10">

                    {/* Intro */}
                    <div className="text-center">
                      <p
                        className="
                          mx-auto
                          mt-2
                          max-w-2xl
                          text-xs
                          leading-relaxed
                          text-white/70
                          sm:mt-3
                          sm:text-sm
                          lg:text-base
                        "
                      >
                        A premium ecosystem for bullion and allied sectors —
                        built like a{" "}

                        <span className="font-semibold text-white/90">
                          Digital Gold &amp; Bullion Platform
                        </span>
                        .
                      </p>
                    </div>

                    {/* Module Cards */}
                    <div
                      className="
                        mt-4
                        grid
                        grid-cols-1
                        gap-2.5
                        sm:mt-6
                        sm:grid-cols-2
                        sm:gap-3
                        lg:mt-8
                        lg:grid-cols-4
                        lg:gap-4
                      "
                    >
                      {modules8.map((m) => (
                        <ModuleCard
                          key={m.title}
                          {...m}
                        />
                      ))}
                    </div>

                  </div>
                </div>
              </section>

            </div>

            {/* Platforms */}
            <section
              id="platforms"
              className="scroll-mt-[106px] py-0"
            >
              <LazySection minHeight={180}>
                <OxyEcosystem />
              </LazySection>
            </section>

          </div>
        </div>
      </main>

      {/* About / Footer */}
      <section
        id="about"
        className="
          relative
          z-10
          mt-10
          scroll-mt-[106px]
          sm:mt-14
          lg:mt-20
        "
      >
        <OxyGoldFooter />
      </section>
    </div>
  );
}
