import React, { useId } from "react";

const BasicCellSVG: React.FC = () => {
  const patternId = useId();
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 50 50"
      xmlns="http://www.w3.org/2000/svg"
      className="cell-svg"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={patternId}
          patternUnits="userSpaceOnUse"
          width="10"
          height="10"
        >
          <path d="M0 5 L5 0 L10 5 L5 10 Z" fill="var(--cell-pattern)" />
        </pattern>
      </defs>
      <rect width="50" height="50" fill="var(--cell-bg)" />
      <rect width="50" height="50" fill={`url(#${patternId})`} />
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
};

export default BasicCellSVG;
