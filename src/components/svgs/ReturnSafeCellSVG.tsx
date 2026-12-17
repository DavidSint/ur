import React from "react";

const ReturnSafeCellSVG: React.FC = () => (
  <svg
    width="100%"
    height="100%"
    viewBox="0 0 50 50"
    xmlns="http://www.w3.org/2000/svg"
    className="cell-svg"
    aria-hidden="true"
  >
    <rect width="50" height="50" fill="var(--cell-bg)" />
    <path d="M0 0 L15 0 L0 15 Z" fill="var(--return-safe-accent)" />
    <path d="M50 0 L35 0 L50 15 Z" fill="var(--return-safe-accent)" />
    <path d="M0 50 L15 50 L0 35 Z" fill="var(--return-safe-accent)" />
    <path d="M50 50 L35 50 L50 35 Z" fill="var(--return-safe-accent)" />

    <path
      d="M25 14 L34 21 L34 29 C34 34 25 38 25 38 C25 38 16 34 16 29 L16 21 Z"
      fill="var(--return-safe-accent)"
      fillOpacity="0.22"
      stroke="var(--return-safe-accent)"
      strokeOpacity="0.75"
      strokeWidth="1.2"
    />
    <path
      d="M27 21 L22 25 L27 29"
      fill="none"
      stroke="var(--return-safe-accent)"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    <rect
      x="2"
      y="2"
      width="46"
      height="46"
      rx="2"
      fill="none"
      stroke="var(--cell-inner-stroke)"
      strokeWidth="1"
    />
  </svg>
);

export default ReturnSafeCellSVG;
