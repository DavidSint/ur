import React, { useEffect, useRef } from "react";
import { GameState, LifetimeStats, MatchStats, Player } from "../gameTypes";

interface GameOverModalProps {
  isOpen: boolean;
  winner: Player | null;
  gameMode: GameState["gameMode"];
  stats: MatchStats;
  lifetimeStats: LifetimeStats;
  onPlayAgain: () => void;
  onClose: () => void;
}

const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  winner,
  gameMode,
  stats,
  lifetimeStats,
  onPlayAgain,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogElement = dialogRef.current;
    if (!dialogElement) return;
    if (isOpen && !dialogElement.open) {
      dialogElement.showModal();
    } else if (!isOpen && dialogElement.open) {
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
      if (event.target === dialogElement) onClose();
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

  if (!winner) return null;

  const isPlayerVictory = gameMode === "vsAI" && winner === "black";
  const headline =
    gameMode === "vsAI"
      ? isPlayerVictory
        ? "Royal Victory"
        : "The AI Prevails"
      : `${winner === "black" ? "Black" : "White"} Wins`;

  return (
    <dialog ref={dialogRef} className="modal gameover-modal">
      <div className="gameover-crest" aria-hidden="true">
        {isPlayerVictory || gameMode === "twoPlayer" ? "✦" : "❖"}
      </div>
      <h2>{headline}</h2>
      <p className="gameover-subtitle">
        {gameMode === "vsAI"
          ? isPlayerVictory
            ? "All seven of your pieces have completed the journey."
            : "White bore all seven pieces off first."
          : `All seven ${winner} pieces have exited the board.`}
      </p>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-value">{stats.turns}</span>
          <span className="stat-label">Total Moves</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">
            {stats.captures.black} / {stats.captures.white}
          </span>
          <span className="stat-label">Captures (B / W)</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">
            {stats.rosettes.black} / {stats.rosettes.white}
          </span>
          <span className="stat-label">Rosettes (B / W)</span>
        </div>
      </div>

      {gameMode === "vsAI" && (
        <div className="lifetime-bar">
          <span>
            Record: <strong>{lifetimeStats.vsAIWins}W</strong> –{" "}
            <strong>{lifetimeStats.vsAILosses}L</strong>
          </span>
          <span>
            Streak: <strong>{lifetimeStats.streak}</strong> (Best{" "}
            {lifetimeStats.bestStreak})
          </span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="secondary-btn" onClick={onClose}>
          View Board
        </button>
        <button
          type="button"
          className="primary-btn"
          onClick={onPlayAgain}
          autoFocus
        >
          Play Again
        </button>
      </div>
    </dialog>
  );
};

export default GameOverModal;
