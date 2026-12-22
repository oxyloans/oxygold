import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  MapPin,
  Phone,
  PhoneCall,
  Mail,
  ShieldCheck,
  Award,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import LandingHeader from "./LandingpageHeader";
import OxyGoldFooter from "../components/OxyGoldFooter";

export default function AboutUs() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div
      className="min-h-screen w-full text-white flex flex-col"
      style={{
        background:
          "radial-gradient(1100px 600px at 15% 5%, rgba(91, 46, 255, 0.22) 0%, transparent 60%), radial-gradient(900px 520px at 88% 12%, rgba(212, 175, 55, 0.14) 0%, transparent 58%), linear-gradient(180deg, #1b063b 0%, #2B0A59 45%, #16052e 100%)",
      }}
    >
      <LandingHeader />

      <main className="flex-1 pt-[104px] pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto space-y-10">
          {/* Hero / Intro */}
          <section className="rounded-3xl border border-amber-400/25 bg-white/[0.04] backdrop-blur-md p-6 sm:p-10 shadow-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-semibold uppercase tracking-wider mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              About Us
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
              OXYGOLD.AI — India&apos;s Digital Gold &amp; Bullion Platform
            </h1>
            <p className="mt-4 text-base sm:text-lg text-gray-200/90 leading-relaxed max-w-3xl">
              <strong className="text-amber-300">OXYGOLD.AI</strong> is operated by{" "}
              <strong className="text-white">OXYIDEAS PARTNERS LLP</strong>, a registered Indian
              enterprise building a transparent, technology-driven ecosystem for 24K digital gold,
              22K hallmarked physical gold jewellery, silver coins, and gold leasing infrastructure.
            </p>
            <p className="mt-3 text-sm sm:text-base text-gray-300/85 leading-relaxed max-w-3xl">
              Our platform combines institutional-grade bullion standards, IBJA-aligned live pricing,
              BIS hallmarked physical gold, and AI-powered customer experiences so investors and
              families across India can buy, sell, hold, and redeem precious metals with complete
              traceability and trust.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm text-[#0d1f3c] transition-transform hover:scale-[1.02]"
                style={{
                  background: "linear-gradient(90deg, #f0bb3a 0%, #d9a020 100%)",
                }}
              >
                Contact Us
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/certificates"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-amber-300 border border-amber-400/35 bg-white/[0.04] hover:bg-amber-400/10 transition-colors"
              >
                <Award className="w-4 h-4" />
                View Our Certificates
              </Link>
            </div>
          </section>

          {/* Official Company Information */}
          <section
            aria-labelledby="company-info-heading"
            className="rounded-3xl border border-amber-400/30 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-6 sm:p-9 shadow-xl"
          >
            <div className="flex items-center gap-2.5 mb-6">
              <ShieldCheck className="w-6 h-6 text-amber-400" />
              <h2
                id="company-info-heading"
                className="text-xl sm:text-2xl font-bold text-amber-300 tracking-tight"
              >
                Company Information
              </h2>
            </div>

            <dl className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  Legal Business Name
                </dt>
                <dd className="mt-1.5 text-base sm:text-lg font-bold text-white">
                  OXYIDEAS PARTNERS LLP
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Brand Name
                </dt>
                <dd className="mt-1.5 text-base sm:text-lg font-bold text-white">
                  OXYGOLD.AI
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5 md:col-span-2">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  Registered Office Address
                </dt>
                <dd className="mt-1.5 text-sm sm:text-base font-medium text-gray-100 leading-relaxed">
                  CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085, India.
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Phone className="w-4 h-4 text-amber-400" />
                  Customer Support
                </dt>
                <dd className="mt-1.5 text-base font-semibold text-white">
                  <a
                    href="tel:+918143271103"
                    className="hover:text-amber-300 transition-colors"
                  >
                    +91 81432 71103
                  </a>
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <PhoneCall className="w-4 h-4 text-amber-400" />
                  Toll-Free Helpline (24/7)
                </dt>
                <dd className="mt-1.5 text-base font-semibold text-white">
                  <a
                    href="tel:04041897778"
                    className="hover:text-amber-300 transition-colors"
                  >
                    040 4189 7778
                  </a>
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5 md:col-span-2">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Mail className="w-4 h-4 text-amber-400" />
                  Email
                </dt>
                <dd className="mt-1.5 text-base font-semibold text-white">
                  <a
                    href="mailto:support@oxygold.ai"
                    className="hover:text-amber-300 transition-colors"
                  >
                    support@oxygold.ai
                  </a>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </main>

      <div className="px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
        <OxyGoldFooter />
      </div>
    </div>
  );
}
