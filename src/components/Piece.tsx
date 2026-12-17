import React, { memo, useId } from "react";
import { Piece } from "../gameTypes";

interface PieceProps {
  piece: Piece;
  isTop: boolean;
  isPossibleStart?: boolean;
  isPreviewed?: boolean;
  isMoving?: boolean;
  isHopping?: boolean;
  style?: React.CSSProperties;
  onSelectMove?: (pieceId: number) => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
  tabIndex?: number;
  interactive?: boolean;
}

const PieceComponent: React.FC<PieceProps> = ({
  piece,
  isTop,
  isPossibleStart = false,
  isPreviewed = false,
  isMoving = false,
  isHopping = false,
  style = {},
  onSelectMove,
  onHoverStart,
  onHoverEnd,
  tabIndex,
  interactive = true,
}) => {
  const gradId = useId();

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      isPossibleStart &&
      onSelectMove &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      onSelectMove(piece.id);
    }
  };

  const isReturn = piece.journey === "return";
  const pieceClasses = [
    "piece",
    `player-${piece.player}`,
    isReturn ? "return-journey" : "",
    isTop ? "top-piece" : "stacked-piece",
    isPossibleStart ? "possible-start" : "",
    isPreviewed ? "is-previewed" : "",
    isMoving ? "is-moving" : "",
    isHopping ? "is-hopping" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const isBlack = piece.player === "black";
  const isButton = interactive && isPossibleStart;

  return (
    <div
      className={pieceClasses}
      title={`${isBlack ? "Black" : "White"} piece${isReturn ? " (Return journey)" : ""}`}
      aria-label={
        isButton
          ? `${isBlack ? "Black" : "White"} piece${isReturn ? " on return journey" : ""}, movable`
          : undefined
      }
      style={style}
      tabIndex={interactive ? tabIndex : undefined}
      role={isButton ? "button" : undefined}
      onClick={
        isButton && onSelectMove
          ? (e) => {
              e.stopPropagation();
              onSelectMove(piece.id);
            }
          : undefined
      }
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onFocus={onHoverStart}
      onBlur={onHoverEnd}
      onKeyDown={handleKeyDown}
    >
      <svg
        viewBox="0 0 36 36"
        className="piece-svg"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradId} cx="35%" cy="30%" r="70%">
            {isBlack ? (
              <>
                <stop offset="0%" stopColor="#4c433c" />
                <stop offset="55%" stopColor="#1e1916" />
                <stop offset="100%" stopColor="#0c0a09" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#fffdf7" />
                <stop offset="60%" stopColor="#ebe2cf" />
                <stop offset="100%" stopColor="#cbbca0" />
              </>
            )}
          </radialGradient>
        </defs>

        <circle
          cx="18"
          cy="18"
          r="16.5"
          fill={`url(#${gradId})`}
          stroke={isBlack ? "#d4a64a" : "#2e548a"}
          strokeWidth="1.6"
        />

        <circle
          cx="18"
          cy="18"
          r="12"
          fill="none"
          stroke={
            isReturn
              ? "#34c7b5"
              : isBlack
                ? "rgba(212, 166, 74, 0.55)"
                : "rgba(46, 84, 138, 0.45)"
          }
          strokeWidth={isReturn ? "2.1" : "1.1"}
          strokeDasharray={isReturn ? "none" : "2.5 2"}
        />

        {isReturn ? (
          <path
            d="M18 10.5 L21 15.5 L25.5 18 L21 20.5 L18 25.5 L15 20.5 L10.5 18 L15 15.5 Z"
            fill="#34c7b5"
            stroke={isBlack ? "#161310" : "#1e3a63"}
            strokeWidth="0.9"
          />
        ) : (
          <>
            <circle
              cx="18"
              cy="18"
              r="3.2"
              fill={isBlack ? "#d4a64a" : "#2e548a"}
            />
            {[0, 90, 180, 270].map((angle) => (
              <circle
                key={angle}
                cx="18"
                cy="9"
                r="1.35"
                fill={isBlack ? "#e4be6b" : "#3a66a5"}
                transform={`rotate(${angle} 18 18)`}
              />
            ))}
          </>
        )}
      </svg>
    </div>
  );
};

export default memo(PieceComponent);
