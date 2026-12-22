import React from "react";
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
      
      <div className="max-w-8xl mx-auto sm:px-4 px-2  relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14">
          {/* Column 1: Logo + About */}
          <div className="space-y-5">
            <img  
              src={Logo} 
              alt="OxyGold Logo" 
              width={210}
              height={64}
              className="h-14 md:h-16 w-auto object-contain cursor-pointer"
            />
            <p className="text-gray-300/90 text-base leading-relaxed max-w-md">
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
          </div>

          {/* Column 2: Company Information & Contact */}
          <div className="space-y-4">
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
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 sm:gap-4">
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
            <span className="text-gray-600">|</span>
            {links.map((link, idx) => (
              <React.Fragment key={link.href}>
                {idx > 0 && <span className="text-gray-600">|</span>}
                <a href={link.href} className="hover:text-amber-400 transition-colors">
                  {link.label}
                </a>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

