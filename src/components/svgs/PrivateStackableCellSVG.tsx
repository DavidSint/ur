import React from "react";
import { Player } from "../../gameTypes";

interface PrivateStackableCellSVGProps {
  owner?: Player | null;
}

const PrivateStackableCellSVG: React.FC<PrivateStackableCellSVGProps> = ({
  owner = null,
}) => {
  const ringStroke =
    owner === "black"
      ? "var(--accent-gold)"
      : owner === "white"
        ? "var(--accent-lapis-light)"
        : "var(--private-stack-stroke)";

  const centerFill =
    owner === "black"
      ? "var(--accent-gold)"
      : owner === "white"
        ? "var(--accent-lapis-light)"
        : "var(--private-stack-stroke)";

  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 50 50"
      xmlns="http://www.w3.org/2000/svg"
      className="cell-svg"
      aria-hidden="true"
    >
      <rect width="50" height="50" fill="var(--cell-bg)" />
      {owner && (
        <rect
          width="50"
          height="50"
          fill={ringStroke}
          fillOpacity={owner === "black" ? 0.14 : 0.18}
        />
      )}
      <circle
        cx="25"
        cy="25"
        r="19"
        fill="none"
        stroke={ringStroke}
        strokeWidth="1.75"
        strokeDasharray="4 2.5"
      />
      <circle
        cx="25"
        cy="25"
        r="13.5"
        fill="none"
        stroke={ringStroke}
        strokeOpacity="0.8"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      <circle
        cx="25"
        cy="25"
        r="8"
        fill="none"
        stroke={ringStroke}
        strokeOpacity="0.65"
        strokeWidth="1.25"
      />
      <circle cx="25" cy="25" r="3" fill={centerFill} />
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

export default PrivateStackableCellSVG;
