import React from "react";
import { EventBanner, GameState, Player } from "../gameTypes";

interface GameInfoProps {
  currentPlayer: Player;
  message: string;
  status: GameState["status"];
  winner: Player | null;
  gameMode: GameState["gameMode"];
  eventBanner: EventBanner | null;
}

const GameInfo: React.FC<GameInfoProps> = ({
  currentPlayer,
  message,
  status,
  winner,
  gameMode,
  eventBanner,
}) => {
  const playerLabel =
    gameMode === "vsAI"
      ? currentPlayer === "black"
        ? "Your Turn"
        : "AI Turn"
      : currentPlayer === "black"
        ? "Black's Turn"
        : "White's Turn";

  let statusPill = "Ready";
  switch (status) {
    case "rolling":
      statusPill = "Roll";
      break;
    case "moving":
      statusPill = "Move";
      break;
    case "ai_thinking":
      statusPill = "Thinking";
      break;
    case "ai_rolled":
      statusPill = "AI Move";
      break;
    case "animating":
      statusPill = "Moving";
      break;
    case "black_wins":
    case "white_wins":
    case "game_over":
      statusPill = "Finished";
      break;
  }

  return (
    <div className="game-hud" aria-live="polite">
      <div className="hud-turn-row">
        <span className={`turn-swatch ${currentPlayer}`} aria-hidden="true" />
        <span className="hud-player-label">
          {winner
            ? gameMode === "vsAI"
              ? winner === "black"
                ? "Victory!"
                : "AI Wins"
              : `${winner === "black" ? "Black" : "White"} Wins!`
            : playerLabel}
        </span>
        <span className={`hud-status-pill status-${status}`}>{statusPill}</span>
      </div>

      {eventBanner ? (
        <div
          key={eventBanner.id}
          className={`event-banner kind-${eventBanner.kind}`}
        >
          {eventBanner.text}
        </div>
      ) : (
        <p className="hud-message">{message}</p>
      )}
    </div>
  );
};

export default GameInfo;
