import React, { useEffect, useRef } from "react";
import PrivateStackableCellSVG from "./svgs/PrivateStackableCellSVG";
import ReturnSafeCellSVG from "./svgs/ReturnSafeCellSVG";
import RosetteCellSVG from "./svgs/RosetteCellSVG";
import StackableCellSVG from "./svgs/StackableCellSVG";

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogElement = dialogRef.current;
    if (!dialogElement) return;

    if (isOpen) {
      if (!dialogElement.open) {
        dialogElement.showModal();
      }
    } else if (dialogElement.open) {
      dialogElement.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialogElement = dialogRef.current;
    if (!dialogElement) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (dialogElement && event.target === dialogElement) {
        onClose();
      }
    };

    dialogElement.addEventListener("close", onClose);
    dialogElement.addEventListener("cancel", handleCancel);
    dialogElement.addEventListener("click", handleClickOutside);

    return () => {
      dialogElement.removeEventListener("close", onClose);
      dialogElement.removeEventListener("cancel", handleCancel);
      dialogElement.removeEventListener("click", handleClickOutside);
    };
  }, [onClose]);

  return (
    <dialog ref={dialogRef} className="modal rules-modal">
      <div className="modal-header">
        <h2>The Royal Game of Ur</h2>
        <button
          type="button"
          className="modal-close-x"
          onClick={onClose}
          aria-label="Close rules"
        >
          ✕
        </button>
      </div>

      <div className="rules-visual-guide">
        <div className="rules-diagram-wrap">
          <svg
            viewBox="0 0 320 120"
            className="rules-path-svg"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Diagram of outbound and return piece paths"
          >
            {[0, 1, 2, 3, 6, 7].map((c) => (
              <rect
                key={`r0-${c}`}
                x={c * 40 + 2}
                y={2}
                width={36}
                height={36}
                rx={4}
                fill="var(--cell-bg)"
                stroke="var(--border-color)"
              />
            ))}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
              <rect
                key={`r1-${c}`}
                x={c * 40 + 2}
                y={42}
                width={36}
                height={36}
                rx={4}
                fill="var(--cell-bg)"
                stroke="var(--border-color)"
              />
            ))}
            {[0, 1, 2, 3, 6, 7].map((c) => (
              <rect
                key={`r2-${c}`}
                x={c * 40 + 2}
                y={82}
                width={36}
                height={36}
                rx={4}
                fill="var(--cell-bg)"
                stroke="var(--border-color)"
              />
            ))}
            <path
              d="M 140 100 L 20 100 L 20 60 L 260 60 L 260 100 L 300 100 L 300 60"
              fill="none"
              stroke="var(--accent-gold)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 300 54 L 300 20 L 260 20 L 260 54 L 18 54"
              fill="none"
              stroke="#34c7b5"
              strokeWidth="2.5"
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon points="10,54 20,49 20,59" fill="#34c7b5" />
          </svg>
          <div className="diagram-legend">
            <span>
              <i className="legend-line outbound" /> Black Outbound Path
            </span>
            <span>
              <i className="legend-line return" /> Black Return &amp; Exit
            </span>
          </div>
        </div>

        <div className="rules-square-key">
          <div className="key-item">
            <div className="key-swatch">
              <RosetteCellSVG />
            </div>
            <div>
              <strong>Rosette</strong>
              <span>Grants an immediate extra roll.</span>
            </div>
          </div>
          <div className="key-item">
            <div className="key-swatch">
              <StackableCellSVG />
            </div>
            <div>
              <strong>Stackable Safe</strong>
              <span>
                Holds up to 4 pieces safely; only the top piece can move.
              </span>
            </div>
          </div>
          <div className="key-item">
            <div className="key-swatch">
              <PrivateStackableCellSVG owner="black" />
            </div>
            <div>
              <strong>Private Stackable</strong>
              <span>
                Only the first player to occupy it can stack here until emptied.
              </span>
            </div>
          </div>
          <div className="key-item">
            <div className="key-swatch">
              <ReturnSafeCellSVG />
            </div>
            <div>
              <strong>Return Safe</strong>
              <span>
                Safe only for pieces on their return journey (roll 1 to exit).
              </span>
            </div>
          </div>
        </div>
      </div>

      <ol className="rules-list">
        <li>
          <strong>Objective:</strong> Be the first player to move all 7 pieces
          around the board and exit on the return journey.
        </li>
        <li>
          <strong>Tetrahedral Dice:</strong> Rolls 1–4 with 40% chance of
          rolling 2 and 20% each for 1, 3, or 4.
        </li>
        <li>
          <strong>Outbound &amp; Return:</strong> Enter on your home row (safe),
          cross the shared middle track to your far side squares, then loop onto
          the opponent&apos;s side squares and back along the middle row to
          exit. Return pieces show a turquoise crown motif.
        </li>
        <li>
          <strong>Capturing:</strong> Land on a single opponent piece on a
          non-safe, non-stackable square traveling in the same direction
          (outbound or return) to send it back to start.
        </li>
        <li>
          <strong>Exact Exit:</strong> You must roll the exact number needed to
          bear a piece off the board past the Return Safe square.
        </li>
      </ol>

      <div className="modal-actions">
        <button
          type="button"
          onClick={onClose}
          className="primary-btn"
          autoFocus
        >
          Got It
        </button>
      </div>
    </dialog>
  );
};

export default RulesModal;
