import React, { useEffect, useRef, useState } from 'react';
import { Headset, PhoneCall, X } from 'lucide-react';

interface TollFreeHelplineBadgeProps {
  phoneNumber?: string;
  displayNumber?: string;
  className?: string;
}

const TollFreeHelplineBadge: React.FC<TollFreeHelplineBadgeProps> = ({
  phoneNumber = '04041897778',
  displayNumber = '040 4189 7778',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <aside
      ref={containerRef}
      aria-label="Toll Free Helpline"
      className={`pointer-events-none fixed bottom-4 right-3 sm:bottom-6 sm:right-6 z-[9990] flex flex-col items-end ${className}`}
    >
      {/* Expanded Floating Toll-Free Call Pill */}
      <div
        id="toll-free-helpline-popover"
        className={`mb-3 transition-all duration-200 origin-bottom-right ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto visible'
            : 'opacity-0 scale-95 translate-y-2 pointer-events-none invisible'
        }`}
      >
        <a
          href={`tel:${phoneNumber}`}
          onClick={() => setIsOpen(false)}
          aria-label={`Call 24/7 Toll Free Helpline ${displayNumber}`}
          title={`Call 24/7 Toll Free Helpline: ${displayNumber}`}
          className="group relative flex items-center gap-3.5 sm:gap-4 rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 backdrop-blur-xl border border-amber-400/40 hover:border-amber-300 shadow-[0_12px_36px_rgba(0,0,0,0.65)] hover:shadow-[0_14px_38px_rgba(212,175,55,0.32)] transition-all duration-300 hover:scale-[1.02] text-decoration-none"
          style={{
            background: 'linear-gradient(135deg, rgba(26, 10, 46, 0.92) 0%, rgba(15, 3, 30, 0.95) 100%)',
          }}
        >
          <div className="flex flex-col items-start text-left leading-tight">
            <span className="text-[9.5px] sm:text-[10.5px] font-bold tracking-wider text-amber-300/90 uppercase whitespace-nowrap">
              TOLL FREE HELPLINE • 24/7
            </span>
            <span className="mt-1 text-sm sm:text-[15px] font-extrabold tracking-wide text-white group-hover:text-[#F5D36C] transition-colors whitespace-nowrap">
              {displayNumber}
            </span>
          </div>

          <div
            className="flex h-10 w-10 sm:h-11 sm:w-11 flex-shrink-0 items-center justify-center rounded-full shadow-md group-hover:scale-105 transition-transform duration-200"
            style={{
              background: 'linear-gradient(135deg, #F5D36C 0%, #D4AF37 50%, #B8962E 100%)',
            }}
          >
            <PhoneCall size={18} className="text-[#2B0A59]" />
          </div>
        </a>
      </div>

      {/* Circular Floating Support Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="toll-free-helpline-popover"
        aria-label={isOpen ? 'Close toll free helpline menu' : 'Open 24/7 toll free helpline'}
        title={isOpen ? 'Close' : '24/7 Toll Free Helpline'}
        className="pointer-events-auto group relative flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full border border-amber-300/60 shadow-[0_8px_28px_rgba(15,3,38,0.65),0_0_20px_rgba(212,175,55,0.35)] hover:shadow-[0_10px_32px_rgba(212,175,55,0.5)] transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer"
        style={{
          background: 'linear-gradient(135deg, #F5D36C 0%, #D4AF37 50%, #B8962E 100%)',
        }}
      >
        <span
          className="pointer-events-none absolute -inset-1 rounded-full bg-amber-400/25 blur-md opacity-70 group-hover:opacity-100 transition-opacity"
          aria-hidden="true"
        />
        {isOpen ? (
          <X size={22} strokeWidth={2.5} className="relative z-10 text-[#2B0A59] transition-transform duration-200" />
        ) : (
          <Headset size={23} strokeWidth={2.2} className="relative z-10 text-[#2B0A59] transition-transform duration-200 group-hover:scale-105" />
        )}
      </button>
    </aside>
  );
};

export default TollFreeHelplineBadge;
