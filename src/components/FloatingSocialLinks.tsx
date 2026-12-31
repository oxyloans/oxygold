import React from 'react';

type SocialItem = {
  name: string;
  label: string;
  href: string;
  bgStyle: React.CSSProperties;
  icon: React.ReactNode;
};

const SOCIAL_LINKS: SocialItem[] = [
  {
    name: 'Instagram',
    label: 'Follow OxyGold on Instagram',
    href: 'https://www.instagram.com/oxygold.ai_?avpt=MnNzNTRpaGVkN2J1',
    bgStyle: {
      background:
        'linear-gradient(135deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)',
    },
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 sm:h-5 sm:w-5 text-white"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    name: 'X',
    label: 'Follow OxyGold on X',
    href: 'https://x.com/OxyGold_',
    bgStyle: {
      background: '#0F1419',
    },
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-white"
        aria-hidden="true"
      >
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    name: 'LinkedIn',
    label: 'Follow OxyGold on LinkedIn',
    href: 'https://www.linkedin.com/company/145509372/',
    bgStyle: {
      background: '#0A66C2',
    },
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-4 w-4 sm:h-5 sm:w-5 text-white"
        aria-hidden="true"
      >
        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
      </svg>
    ),
  },
  {
    name: 'Android App',
    label: 'Download OXYGOLD.AI Android App on Google Play',
    href: 'https://play.google.com/store/apps/details?id=com.oxygold.ai&hl=en_IN',
    bgStyle: {
      background: '#01875F',
    },
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-4 w-4 sm:h-5 sm:w-5 text-white"
        aria-hidden="true"
      >
        <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 0 0-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67a.643.643 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.81 10.81 0 0 0 1 18h22a10.81 10.81 0 0 0-5.4-8.52M7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5m10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
      </svg>
    ),
  },
  {
    name: 'iOS App',
    label: 'Download OXYGOLD.AI iOS App on App Store',
    href: 'https://apps.apple.com/in/app/oxygold-ai/id6816956292',
    bgStyle: {
      background: '#1D1D1F',
    },
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-4 w-4 sm:h-5 sm:w-5 text-white"
        aria-hidden="true"
      >
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.67-.81 1.12-1.94 1-3.07-.96.04-2.13.64-2.82 1.45-.61.71-1.15 1.86-1.01 2.96 1.08.08 2.16-.54 2.83-1.34" />
      </svg>
    ),
  },
];

const FloatingSocialLinks: React.FC = () => {
  return (
    <nav
      aria-label="Social Media Links"
      className="hidden lg:flex fixed left-0 top-1/2 -translate-y-1/2 z-[9990] flex-col items-start shadow-[0_6px_22px_rgba(0,0,0,0.35)]"
    >
      {SOCIAL_LINKS.map((item) => (
        <a
          key={item.name}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          title={item.name}
          style={item.bgStyle}
          className="group relative flex h-11 w-11 items-center justify-center rounded-none transition-all duration-200 hover:w-14 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="transition-transform duration-200 group-hover:scale-110">
            {item.icon}
          </span>
        </a>
      ))}
    </nav>
  );
};

export default FloatingSocialLinks;
