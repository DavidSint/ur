import React from "react";

interface DiceProps {
  diceRoll: number | null;
  rollId?: number;
  onRollDice: () => void;
  disabled: boolean;
  mode?: "interactive" | "display";
  label?: string;
}

const TetraDieVisual: React.FC<{ marked: boolean }> = ({ marked }) => (
  <svg
    viewBox="0 0 28 26"
    className={`tetra-die ${marked ? "marked" : "unmarked"}`}
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <polygon
      points="14,2 26,23 2,23"
      className="tetra-body"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <line
      x1="14"
      y1="2"
      x2="14"
      y2="16.5"
      className="tetra-ridge"
      strokeWidth="1"
    />
    <line
      x1="2"
      y1="23"
      x2="14"
      y2="16.5"
      className="tetra-ridge"
      strokeWidth="1"
    />
    <line
      x1="26"
      y1="23"
      x2="14"
      y2="16.5"
      className="tetra-ridge"
      strokeWidth="1"
    />
    {marked && <polygon points="14,2 18.5,10 9.5,10" className="tetra-tip" />}
  </svg>
);

const Dice: React.FC<DiceProps> = ({
  diceRoll,
  rollId = 0,
  onRollDice,
  disabled,
  mode = "interactive",
  label,
}) => {
  const showInteractiveButton = mode === "interactive";

  return (
    <div className={`dice-area ${mode}`}>
      {showInteractiveButton ? (
        <button
          type="button"
          onClick={onRollDice}
          disabled={disabled}
          className="roll-button"
        >
          {disabled ? "Wait" : "Roll Dice"}
        </button>
      ) : (
        <span className="dice-owner-label">{label ?? "AI Roll"}</span>
      )}

      <div
        key={rollId}
        className={`dice-tray ${rollId > 0 ? "is-rolling" : ""}`}
        aria-live="polite"
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <TetraDieVisual
            key={index}
            marked={diceRoll !== null && index < diceRoll}
          />
        ))}
      </div>

      <span
        className={`dice-result-badge ${diceRoll !== null ? "has-value" : ""}`}
      >
        {diceRoll !== null ? diceRoll : "–"}
      </span>
    </div>
  );
};

export default Dice;
