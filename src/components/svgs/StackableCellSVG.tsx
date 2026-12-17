import React from "react";

const StackableCellSVG: React.FC = () => (
  <svg
    width="100%"
    height="100%"
    viewBox="0 0 50 50"
    xmlns="http://www.w3.org/2000/svg"
    className="cell-svg"
    aria-hidden="true"
  >
    <rect width="50" height="50" fill="var(--cell-bg)" />

    <rect
      x="5"
      y="5"
      width="40"
      height="40"
      rx="2"
      fill="none"
      stroke="var(--stackable-stroke)"
      strokeWidth="1.75"
    />
    <rect
      x="11"
      y="11"
      width="28"
      height="28"
      rx="1.5"
      fill="none"
      stroke="var(--stackable-stroke)"
      strokeOpacity="0.85"
      strokeWidth="1.5"
    />
    <rect
      x="17"
      y="17"
      width="16"
      height="16"
      rx="1"
      fill="none"
      stroke="var(--accent-gold)"
      strokeOpacity="0.45"
      strokeWidth="1.25"
    />
    <circle cx="25" cy="25" r="2.5" fill="var(--accent-gold)" opacity="0.55" />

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

export default StackableCellSVG;
