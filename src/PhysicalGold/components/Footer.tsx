import React from "react";
import { Facebook, Instagram, Twitter, Mail, Phone, PhoneCall, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Logo from "../../assets/oxygoldlogo-wk.webp";
import AppStoreBadge from "../../components/AppStoreBadge";
import "../styles.css";

const Footer: React.FC = () => {
  const navigate = useNavigate();

  return (
    <footer style={{ backgroundColor: "hsl(20, 30%, 10%)", color: "hsl(30, 15%, 70%)" }}>
      <div className="max-w-7xl mx-auto px-4 md:px-4 lg:px-4 sm:px-4 py-8 sm:py-9">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7 mb-6">
          {/* Brand */}
          <div>
            <div className="mb-4">
              <img
                src={Logo}
                alt="OXYGOLD"
                className="h-14 md:h-16 w-auto object-contain cursor-pointer"
                onClick={() => navigate("/physical-gold")}
              />
            </div>
            <p className="text-sm leading-relaxed" style={{ color: "hsl(30, 15%, 70%)" }}>
              Your trusted destination for authentic 22K hallmarked gold jewellery.
              Crafted with precision, delivered with care.
            </p>
            {/* App Store & Google Play Badges */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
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
                  className="w-28 sm:w-32 h-auto"
                />
              </a>

              <AppStoreBadge />
            </div>
          </div>

          {/* Quick Links */}
          {/* <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: "hsl(38, 80%, 55%)" }}>
              Quick Links
            </h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>About Us</a></li>
              <li><a href="#" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>Our Story</a></li>
              <li><a href="#" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>Certifications</a></li>
              <li><a href="#" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>Blog</a></li>
            </ul>
          </div> */}

          {/* Policies */}
          <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: "hsl(38, 80%, 55%)" }}>
              Company &amp; Policies
            </h4>
            <ul className="space-y-2 text-sm">
              <li><button onClick={() => navigate("/about")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>About Us</button></li>
              <li><button onClick={() => navigate("/contact")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>Contact Us</button></li>
              <li><a href="/privacy-policy.html" className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>Privacy Policy</a></li>
              <li><button onClick={() => navigate("/physical-gold/terms-conditions")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>Terms & Conditions</button></li>
              <li><button onClick={() => navigate("/physical-gold/return-refund-exchange-policy")} className="transition-colors hover:text-[#C29B27] cursor-pointer text-left" style={{ color: "hsl(30, 15%, 70%)" }}>Return, Refund & Exchange Policy</button></li>
              {/* <li><button onClick={() => navigate("/physical-gold/shipping-policy")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>Shipping Policy</button></li>
              <li><button onClick={() => navigate("/physical-gold/return-refund-policy")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>Return & Refund Policy</button></li> */}
              <li><button onClick={() => navigate("/physical-gold/faq")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>FAQs</button></li>
            </ul>
          </div>

          {/* Contact Info */}
          <div>
            <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider" style={{ color: "hsl(38, 80%, 55%)" }}>
              Contact Us
            </h4>
            <ul className="space-y-2.5 text-sm" style={{ color: "hsl(30, 15%, 70%)" }}>
              <li>
                <span className="font-semibold" style={{ color: "hsl(38, 80%, 55%)" }}>Legal Business Name:</span>{" "}
                <span className="font-semibold text-white">OXYIDEAS PARTNERS LLP</span>
              </li>
              <li>
                <span className="font-semibold" style={{ color: "hsl(38, 80%, 55%)" }}>Brand Name:</span>{" "}
                <span className="font-semibold text-white">OXYGOLD.AI</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin size={16} className="mt-0.5 flex-shrink-0" style={{ color: "hsl(38, 80%, 55%)" }} />
                <span>Registered Office: CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085, India.</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin size={16} className="mt-0.5 flex-shrink-0" style={{ color: "hsl(38, 80%, 55%)" }} />
                <span>AI Research Center, Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad, Telangana 500049</span>
              </li>
              {/* Toll Free Helpline */}
              <li className="flex items-center gap-2">
                <PhoneCall size={16} className="flex-shrink-0" style={{ color: "hsl(38, 80%, 55%)" }} />
                <a
                  href="tel:04041897778"
                  className="group inline-flex flex-wrap items-center gap-x-1.5 transition-colors hover:text-[#C29B27]"
                  style={{ color: "hsl(30, 15%, 70%)" }}
                  title="Click to call Toll Free: 040 4189 7778"
                >
                  <span className="font-medium transition-colors group-hover:text-[#C29B27]">
                    Toll-Free: 040 4189 7778
                  </span>
                  <span className="text-xs font-medium" style={{ color: "hsl(38, 80%, 55%)" }}>
                    (24/7)
                  </span>
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Phone size={16} className="flex-shrink-0" style={{ color: "hsl(38, 80%, 55%)" }} />
                <a href="tel:+918143271103" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>
                  <span>Customer Support: +91 81432 71103</span>
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail size={16} className="flex-shrink-0" style={{ color: "hsl(38, 80%, 55%)" }} />
                <a href="mailto:support@oxygold.ai" className="transition-colors hover:text-[#C29B27]" style={{ color: "hsl(30, 15%, 70%)" }}>
                  <span>support@oxygold.ai</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-5 flex flex-col md:flex-row justify-between items-center gap-4 text-sm" style={{ borderTop: "1px solid hsl(20, 20%, 20%)" }}>
         
         

          <p style={{ color: "hsl(30, 15%, 60%)" }}>
            © 2026 OxyGold by OXYIDEAS PARTNERS LLP. All rights reserved.
          </p>
          <div className="flex flex-wrap gap-4 md:gap-6 justify-center">
            <a href="/privacy-policy.html" className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>
              Privacy Policy
            </a>
            <button onClick={() => navigate("/physical-gold/terms-conditions")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>
              Terms & Conditions
            </button>
            <button onClick={() => navigate("/physical-gold/cookie-policy")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>
              Cookie Policy
            </button>
            {/* <button onClick={() => navigate("/physical-gold/cancellation-policy")} className="transition-colors hover:text-[#C29B27] cursor-pointer" style={{ color: "hsl(30, 15%, 70%)" }}>
              Cancellation Policy
            </button> */}
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
