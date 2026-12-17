import React from "react";

const RosetteCellSVG: React.FC = () => (
  <svg
    width="100%"
    height="100%"
    viewBox="0 0 50 50"
    xmlns="http://www.w3.org/2000/svg"
    className="cell-svg"
    aria-hidden="true"
  >
    <rect width="50" height="50" fill="var(--cell-rosette-bg)" />
    <rect
      x="2.5"
      y="2.5"
      width="45"
      height="45"
      rx="2"
      fill="none"
      stroke="var(--accent-gold)"
      strokeOpacity="0.45"
      strokeWidth="1"
    />

    {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
      <ellipse
        key={angle}
        cx="25"
        cy="25"
        rx="14"
        ry="5.2"
        fill="var(--rosette-petal)"
        stroke="var(--rosette-stroke)"
        strokeWidth="0.7"
        transform={`rotate(${angle} 25 25)`}
      />
    ))}

    {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((angle) => (
      <circle
        key={angle}
        cx="25"
        cy="8.5"
        r="1.3"
        fill="var(--accent-gold)"
        opacity="0.8"
        transform={`rotate(${angle} 25 25)`}
      />
    ))}

    <circle
      cx="25"
      cy="25"
      r="5.5"
      fill="var(--rosette-center)"
      stroke="var(--rosette-stroke)"
      strokeWidth="1.2"
    />
    <circle cx="25" cy="25" r="2.2" fill="var(--accent-carnelian)" />
  </svg>
);

export default RosetteCellSVG;
