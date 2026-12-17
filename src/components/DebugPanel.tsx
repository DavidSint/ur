import React, { useEffect, useState } from "react";
import { DebugTransitionEntry, GameState } from "../gameTypes";

interface DebugPanelProps {
  gameState: GameState;
  animatingStepIndex: number;
  forcedRoll: number | null;
  onForceRoll: (roll: number | null) => void;
  debugLog: DebugTransitionEntry[];
  onClearLog: () => void;
  onResetGame: () => void;
}

declare global {
  interface Window {
    __UR_DEBUG__?: {
      getState: () => GameState;
      getLog: () => DebugTransitionEntry[];
      forceRoll: (roll: number | null) => void;
      reset: () => void;
    };
  }
}

const DebugPanel: React.FC<DebugPanelProps> = ({
  gameState,
  animatingStepIndex,
  forcedRoll,
  onForceRoll,
  debugLog,
  onClearLog,
  onResetGame,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    window.__UR_DEBUG__ = {
      getState: () => gameState,
      getLog: () => debugLog,
      forceRoll: onForceRoll,
      reset: onResetGame,
    };
    return () => {
      delete window.__UR_DEBUG__;
    };
  }, [gameState, debugLog, onForceRoll, onResetGame]);

  const countPieces = (player: "black" | "white") => {
    const owned = gameState.pieces.filter((p) => p.player === player);
    const start = owned.filter((p) => p.position === -1).length;
    const exited = owned.filter((p) => p.position === 99).length;
    const board = owned.length - start - exited;
    return `${start}/${board}/${exited}`;
  };

  const handleCopyState = () => {
    const payload = JSON.stringify({ gameState, debugLog }, null, 2);
    void navigator.clipboard?.writeText(payload);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        className="debug-toggle-btn"
        onClick={() => setIsOpen(true)}
        title="Open Debug Inspector (VITE_DEBUG=true)"
      >
        DEBUG · {gameState.status}
      </button>
    );
  }

  return (
    <aside className="debug-panel" aria-label="Debug Inspector">
      <div className="debug-panel-header">
        <strong>Debug Inspector (VITE_DEBUG)</strong>
        <button
          type="button"
          className="debug-mini-btn"
          onClick={() => setIsOpen(false)}
        >
          Hide
        </button>
      </div>

      <div className="debug-grid">
        <div>
          <span>Status</span>
          <code>{gameState.status}</code>
        </div>
        <div>
          <span>Player</span>
          <code>{gameState.currentPlayer}</code>
        </div>
        <div>
          <span>Roll</span>
          <code>{gameState.diceRoll ?? "null"}</code>
        </div>
        <div>
          <span>Valid Moves</span>
          <code>{gameState.validMoves.length}</code>
        </div>
        <div>
          <span>Anim Piece</span>
          <code>
            {gameState.animatingPieceId !== null
              ? `#${gameState.animatingPieceId} (${animatingStepIndex + 1}/${gameState.animationPath.length})`
              : "none"}
          </code>
        </div>
        <div>
          <span>B / W (S/B/E)</span>
          <code>
            {countPieces("black")} | {countPieces("white")}
          </code>
        </div>
      </div>

      <div className="debug-force-row">
        <span>Force Next Roll:</span>
        <div className="debug-force-buttons">
          {[null, 1, 2, 3, 4].map((val) => (
            <button
              key={val ?? "auto"}
              type="button"
              className={`debug-mini-btn ${forcedRoll === val ? "active" : ""}`}
              onClick={() => onForceRoll(val)}
            >
              {val === null ? "Auto" : val}
            </button>
          ))}
        </div>
      </div>

      <div className="debug-actions-row">
        <button
          type="button"
          className="debug-mini-btn"
          onClick={handleCopyState}
        >
          Copy State
        </button>
        <button type="button" className="debug-mini-btn" onClick={onClearLog}>
          Clear Log
        </button>
        <button type="button" className="debug-mini-btn" onClick={onResetGame}>
          Reset Game
        </button>
      </div>

      <div className="debug-log" role="log" aria-label="State transitions">
        {debugLog.length === 0 ? (
          <div className="debug-log-empty">No transitions yet.</div>
        ) : (
          debugLog.map((entry) => (
            <div key={entry.id} className="debug-log-row">
              <span className="debug-log-time">{entry.timestamp}</span>
              <span className="debug-log-trans">
                {entry.from} → {entry.to}
              </span>
              <span className="debug-log-meta">
                {entry.player}
                {entry.diceRoll !== null ? ` r=${entry.diceRoll}` : ""}
              </span>
              {entry.detail && (
                <span className="debug-log-detail">{entry.detail}</span>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
};

export default DebugPanel;
