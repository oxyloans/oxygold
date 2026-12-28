import React from "react";
import { Link } from "react-router-dom";
import Logo from "../assets/oxygoldlogo-wk.webp";
import { PhoneCall, ArrowUp, MapPin, Phone, Mail } from "lucide-react";
import AppStoreBadge from "./AppStoreBadge";

type LinkItem = { label: string; href: string };

type OxyGoldFooterProps = {
  aboutText?: string;
  address1?: string;
  address2?: string;
  phones?: string[];
  email?: string;
  links?: LinkItem[];
  year?: number;
};

const DEFAULT_LINKS: LinkItem[] = [
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/contact" },
  { label: "Terms & Conditions", href: "/physical-gold/terms-conditions" },
  { label: "Privacy Policy", href: "/physical-gold/privacy-policy" },
  { label: "Return, Refund & Exchange Policy", href: "/physical-gold/return-refund-exchange-policy" },
  { label: "Cancellation Policy", href: "/physical-gold/cancellation-policy" },
  { label: "Shipping Policy", href: "/physical-gold/shipping-policy" },
];

const footerEcosystemLinks: LinkItem[] = [
  { label: "ASKOXY.AI", href: "https://www.askoxy.ai/" },
  { label: "BLOGS", href: "https://www.askoxy.ai/myblogs" },
  { label: "JOBS", href: "https://www.askoxy.ai/viewjobdetails/default/ALL" },
  { label: "RADHAI", href: "https://www.askoxy.ai/radhAI" },
  { label: "OXYNEWS", href: "https://www.askoxy.ai/oxynews" },
  { label: "OXYJOURNEYS", href: "https://www.oxyjourneys.com/" },
  { label: "TVRADHAKRISHNA.COM", href: "https://tvradhakrishna.com/" },
  { label: "LENDER", href: "https://www.user.oxyloans.com/register" },
  { label: "BORROWER", href: "https://www.user.oxyloans.com/borrower_register" },
  { label: "OXYBRICKS", href: "https://www.oxybricks.world/interact/register/" },
  { label: "STUDY ABROAD", href: "https://www.askoxy.ai/studyabroad" },
  { label: "BHARATH AI STORE", href: "https://www.askoxy.ai/bharath-aistore" },
  { label: "OXYGLOBAL.TECH", href: "https://www.oxyglobal.tech/" },
  { label: "OXYCHAIN", href: "http://bmv.money:2750/" },
  { label: "OXYFINSERV", href: "https://www.oxyfinserv.com/" },
  { label: "OXYLOANS", href: "https://oxyloans.com/" },
  { label: "DRAMA.MONEY", href: "https://drama.money/" },
  { label: "OXYTALENT", href: "https://www.oxytalent.com" },
  { label: "GCCMATE", href: "https://www.askoxy.ai/gccmate" },
  { label: "OXYJET.CLUB", href: "https://www.oxyjet.club/" },
];

export default function OxyGoldFooter({
  aboutText = `OXYGOLD.AI is India's Digital Gold & Bullion Platform — operated by OXYIDEAS PARTNERS LLP, a secure, tech-driven platform designed to bring transparency, trust, and traceability to digital gold, 22K hallmarked jewellery, and silver coins.`,
  address1 = "Registered Office Address: CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085, India.",
  address2 = "AI Research Center, Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad, Telangana 500049",
  phones = ["+91 81432 71103"],
  email = "support@oxygold.ai",
  links = DEFAULT_LINKS,
  year = new Date().getFullYear(),
}: OxyGoldFooterProps) {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <footer className="w-full border-t border-white/10 pt-9 pb-5 text-white relative overflow-hidden">
      {/* Subtle gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-white/[0.02] to-transparent pointer-events-none" />
      
      <div className="max-w-8xl mx-auto sm:px-4 px-2 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Column 1: Logo + About + App Badges + Social Links */}
          <div className="space-y-5 lg:col-span-4">
            <img  
              src={Logo} 
              alt="OxyGold Logo" 
              width={210}
              height={64}
              className="h-14 md:h-16 w-auto object-contain cursor-pointer"
            />
            <p className="text-gray-300/90 text-sm sm:text-base leading-relaxed max-w-md">
              {aboutText}
            </p>

            {/* App Store & Google Play Badges */}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="https://play.google.com/store/apps/details?id=com.oxygold.ai&hl=en_IN"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Download OXYGOLD App on Google Play Store"
                className="inline-block transition-transform duration-200 hover:scale-105"
              >
                <img
                  src="https://s2.rdbuz.com/web/images/homeV2/appinstall/playStore.svg"
                  alt="Get it on Google Play"
                  loading="lazy"
                  width={128}
                  height={38}
                  className="w-28 sm:w-32 h-auto"
                />
              </a>

              <AppStoreBadge />
            </div>

            {/* Social Media Links (Mobile & Tablet only; desktop uses floating bar) */}
            <div className="pt-1 lg:hidden">
              <span className="block text-[11px] font-semibold uppercase tracking-widest text-amber-300/80 mb-2.5">
                Follow Us
              </span>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.instagram.com/oxygold.ai_?avpt=MnNzNTRpaGVkN2J1"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow OxyGold on Instagram"
                  title="Instagram"
                  style={{ background: "linear-gradient(135deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)" }}
                  className="flex h-9 w-9 items-center justify-center rounded-none text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-95"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </a>
                <a
                  href="https://x.com/OxyGold_"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow OxyGold on X"
                  title="X (Twitter)"
                  style={{ background: "#0F1419" }}
                  className="flex h-9 w-9 items-center justify-center rounded-none border border-white/15 text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-125 active:scale-95"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                <a
                  href="https://www.linkedin.com/company/145509372/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow OxyGold on LinkedIn"
                  title="LinkedIn"
                  style={{ background: "#0A66C2" }}
                  className="flex h-9 w-9 items-center justify-center rounded-none text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-95"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Column 3: Company & Policies */}
          <div className="space-y-4 md:col-span-2 lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-amber-300/80 m-0">
              Company &amp; Policies
            </h3>
            <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col gap-x-6 gap-y-2.5 pt-1">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="inline-block py-0.5 text-sm text-gray-300/90 hover:text-amber-300 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {/* Column 2: Company Information & Contact */}
          <div className="space-y-4 lg:col-span-5">
            <span className="text-xs font-semibold uppercase tracking-widest text-amber-300/80">
              COMPANY INFORMATION &amp; OFFICE ADDRESS
            </span>

            <div className="flex flex-col gap-2.5 mt-4 text-gray-300/90 text-sm sm:text-base leading-relaxed pt-1">
              <div className="text-sm sm:text-base text-gray-200">
                <span className="font-semibold text-amber-300">Legal Business Name:</span>{" "}
                <span className="font-bold text-white">OXYIDEAS PARTNERS LLP</span>
                <span className="mx-2 text-gray-500">|</span>
                <span className="font-semibold text-amber-300">Brand Name:</span>{" "}
                <span className="font-bold text-white">OXYGOLD.AI</span>
              </div>
              <div className="flex gap-2.5 items-start">
                <MapPin size={16} className="mt-1 text-amber-400 flex-shrink-0" aria-hidden="true" />
                <p className="m-0 leading-relaxed">{address1}</p>
              </div>
              <div className="flex gap-2.5 items-start">
                <MapPin size={16} className="mt-1 text-amber-400 flex-shrink-0" aria-hidden="true" />
                <p className="m-0 leading-relaxed text-gray-400 text-xs sm:text-sm">{address2}</p>
              </div>
              <div className="flex gap-2.5 items-center">
                <PhoneCall size={15} className="text-amber-400 flex-shrink-0" aria-hidden="true" />
                <a
                  href="tel:04041897778"
                  className="inline-flex flex-wrap items-center gap-x-1.5 text-sm text-gray-200 hover:text-amber-300 transition-colors"
                  title="Click to call Toll Free: 040 4189 7778"
                >
                  <span className="font-medium">Toll-Free: 040 4189 7778</span>
                  <span className="text-xs font-medium text-amber-400">(24/7)</span>
                </a>
              </div>
              <div className="flex gap-2.5 items-center">
                <Phone size={15} className="text-amber-400 flex-shrink-0" aria-hidden="true" />
                <span className="text-sm text-gray-300/90">
                  Customer Support:{" "}
                  {phones.map((p, idx) => (
                    <React.Fragment key={p}>
                      {idx > 0 && " , "}
                      <a
                        href={`tel:${p.replace(/\s+/g, "")}`}
                        className="hover:text-amber-300 transition-colors"
                      >
                        {p}
                      </a>
                    </React.Fragment>
                  ))}
                </span>
              </div>
              <div className="flex gap-2.5 items-center">
                <Mail size={15} className="text-amber-400 flex-shrink-0" aria-hidden="true" />
                <span className="text-sm text-gray-300/90">
                  Email:{" "}
                  <a
                    href={`mailto:${email}`}
                    className="hover:text-amber-300 transition-colors"
                    title="Email Us"
                  >
                    {email}
                  </a>
                </span>
              </div>
            </div>
          </div>

        </div>

        {/* Disclaimer Section */}
        <div className="mt-7 p-3.5 rounded-2xl bg-gradient-to-br from-white/[0.03] to-white/[0.01] border border-white/10 backdrop-blur-sm">
          <p className="text-xs sm:text-sm text-gray-300/80 leading-relaxed text-center max-w-6xl mx-auto">
            <span className="font-semibold text-yellow-400">Disclaimer:</span>{" "}
           OXYGOLD.AI provides digital infrastructure only and does not assume physical custody unless specified. Users are responsible for due diligence prior to transactions.
          </p>
        </div>

        {/* Ecosystem Links */}
        <nav
          aria-label="OXY Ecosystem"
          className="mt-6 pt-5 border-t border-white/10"
        >
          <div className="mx-auto flex max-w-[1060px] flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:gap-x-6 sm:gap-y-2.5 text-center">
            {footerEcosystemLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-white/80 hover:text-amber-300 transition-colors whitespace-nowrap"
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>

        {/* Bottom row */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-gray-400/80 w-full text-center sm:text-left">
          <p className="m-0">
            © {year}-{year + 1} OXYGOLD.AI (OXYIDEAS PARTNERS LLP). All rights reserved.
          </p>
          <button
            type="button"
            onClick={scrollToTop}
            className="group inline-flex items-center gap-1.5 text-gray-400/90 hover:text-amber-400 transition-colors bg-transparent border-0 p-0 cursor-pointer font-medium text-xs"
            aria-label="Back to Top"
            title="Back to Top"
          >
            <span>Back to Top</span>
            <ArrowUp size={13} className="transition-transform group-hover:-translate-y-0.5 text-amber-400/90 group-hover:text-amber-400" />
          </button>
        </div>
      </div>
    </footer>
  );
}

