import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  MapPin,
  Phone,
  PhoneCall,
  Mail,
  Clock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import LandingHeader from "./LandingpageHeader";
import OxyGoldFooter from "../components/OxyGoldFooter";

export default function ContactUs() {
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
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Page Header */}
          <section className="rounded-3xl border border-amber-400/25 bg-white/[0.04] backdrop-blur-md p-6 sm:p-10 shadow-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-semibold uppercase tracking-wider mb-4">
              <PhoneCall className="w-3.5 h-3.5" />
              Contact Us
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
              Get in Touch with OXYGOLD.AI
            </h1>
            <p className="mt-3 text-base sm:text-lg text-gray-200/90 leading-relaxed max-w-3xl">
              Have questions about digital gold, physical hallmarked gold orders, or your account?
              Reach out to <strong className="text-white">OXYIDEAS PARTNERS LLP</strong> (operating{" "}
              <strong className="text-amber-300">OXYGOLD.AI</strong>) through our official customer
              support channels below.
            </p>
          </section>

          {/* Company Information & Contact Details */}
          <section
            aria-labelledby="contact-company-info"
            className="rounded-3xl border border-amber-400/30 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-6 sm:p-9 shadow-xl"
          >
            <div className="flex items-center gap-2.5 mb-6">
              <ShieldCheck className="w-6 h-6 text-amber-400" />
              <h2
                id="contact-company-info"
                className="text-xl sm:text-2xl font-bold text-amber-300 tracking-tight"
              >
                Company Information
              </h2>
            </div>

            <dl className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  Legal Business Name
                </dt>
                <dd className="mt-1.5 text-lg font-bold text-white">
                  OXYIDEAS PARTNERS LLP
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Brand Name
                </dt>
                <dd className="mt-1.5 text-lg font-bold text-white">
                  OXYGOLD.AI
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5 md:col-span-2">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  Registered Office Address
                </dt>
                <dd className="mt-1.5 text-base font-medium text-gray-100 leading-relaxed">
                  CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085, India.
                </dd>
                <p className="mt-2 text-xs sm:text-sm text-gray-400">
                  AI Research Center: Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad,
                  Telangana 500049, India.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Phone className="w-4 h-4 text-amber-400" />
                  Customer Support
                </dt>
                <dd className="mt-1.5 text-lg font-semibold text-white">
                  <a
                    href="tel:+918143271103"
                    className="hover:text-amber-300 transition-colors"
                  >
                    +91 81432 71103
                  </a>
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <PhoneCall className="w-4 h-4 text-amber-400" />
                  Toll-Free
                </dt>
                <dd className="mt-1.5 text-lg font-semibold text-white">
                  <a
                    href="tel:04041897778"
                    className="hover:text-amber-300 transition-colors"
                  >
                    040 4189 7778
                  </a>{" "}
                  <span className="text-xs font-medium text-amber-400">(24/7)</span>
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Mail className="w-4 h-4 text-amber-400" />
                  Email
                </dt>
                <dd className="mt-1.5 text-lg font-semibold text-white">
                  <a
                    href="mailto:support@oxygold.ai"
                    className="hover:text-amber-300 transition-colors"
                  >
                    support@oxygold.ai
                  </a>
                </dd>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-5">
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300/80">
                  <Clock className="w-4 h-4 text-amber-400" />
                  Support Hours
                </dt>
                <dd className="mt-1.5 text-sm sm:text-base text-gray-200">
                  24/7 Toll-Free Helpline • Email &amp; Phone Support: Mon – Sat, 9:30 AM – 6:30 PM IST
                </dd>
              </div>
            </dl>

            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-300">
              <span>
                Learn more about our company on the{" "}
                <Link to="/about" className="text-amber-300 font-semibold hover:underline">
                  About Us
                </Link>{" "}
                page.
              </span>
              <div className="flex flex-wrap gap-4">
                <Link to="/terms" className="hover:text-amber-300 transition-colors">
                  Terms &amp; Conditions
                </Link>
                <Link to="/privacy" className="hover:text-amber-300 transition-colors">
                  Privacy Policy
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <div className="px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
        <OxyGoldFooter />
      </div>
    </div>
  );
}
