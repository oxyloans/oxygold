import React from "react";

const APP_STORE_URL = "https://apps.apple.com/in/app/oxygold-ai/id6816956292";

/** Clickable Apple App Store download badge matching the Google Play badge sizing. */
export const AppStoreBadge: React.FC = () => (
  <a
    href={APP_STORE_URL}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Download OXYGOLD.AI App on the App Store"
    className="inline-block transition-transform duration-200 hover:scale-105"
  >
    <svg
      viewBox="0 0 135 40"
      width={128}
      height={38}
      className="w-28 sm:w-32 h-auto"
      aria-hidden="true"
    >
      <rect
        x="0.5"
        y="0.5"
        width="134"
        height="39"
        rx="5.5"
        fill="#000000"
        stroke="#A6A6A6"
        strokeWidth="1"
      />
      <path
        d="M27.3 20.5c0-2.6 2.1-3.9 2.2-4-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.8 1.3 10.3.9 1.2 1.9 2.6 3.2 2.5 1.3-.1 1.8-.8 3.4-.8 1.5 0 2 .8 3.4.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.8-1.1-2.8-4Zm-2.6-7.7c.7-.9 1.2-2.1 1.1-3.3-1 .1-2.3.7-3.1 1.6-.6.8-1.2 2-1.1 3.2 1.2.1 2.4-.6 3.1-1.5Z"
        fill="#FFFFFF"
      />
      <text
        x="41"
        y="15"
        fill="#FFFFFF"
        fontSize="7.2"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
        fontWeight="500"
        letterSpacing="0.02em"
      >
        Download on the
      </text>
      <text
        x="41"
        y="29"
        fill="#FFFFFF"
        fontSize="14.5"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
        fontWeight="600"
        letterSpacing="-0.01em"
      >
        App Store
      </text>
    </svg>
  </a>
);

export default AppStoreBadge;
