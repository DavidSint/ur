import React, { useEffect, useRef } from "react";
import {
  AIDifficulty,
  AISpeed,
  GameState,
  ThemePreference,
} from "../gameTypes";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentGameMode: GameState["gameMode"];
  onGameModeChange: (newMode: GameState["gameMode"]) => void;
  currentShouldPersistState: GameState["shouldPersistState"];
  onGameStateChange: (shouldSaveState: boolean) => void;
  aiDifficulty: AIDifficulty;
  onAIDifficultyChange: (difficulty: AIDifficulty) => void;
  aiSpeed: AISpeed;
  onAISpeedChange: (speed: AISpeed) => void;
  soundEnabled: boolean;
  onSoundToggle: (enabled: boolean) => void;
  hapticsEnabled: boolean;
  onHapticsToggle: (enabled: boolean) => void;
  autoMoveSingle: boolean;
  onAutoMoveToggle: (enabled: boolean) => void;
  showPathHints: boolean;
  onPathHintsToggle: (enabled: boolean) => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  onRestartGame: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  currentGameMode,
  onGameModeChange,
  currentShouldPersistState,
  onGameStateChange,
  aiDifficulty,
  onAIDifficultyChange,
  aiSpeed,
  onAISpeedChange,
  soundEnabled,
  onSoundToggle,
  hapticsEnabled,
  onHapticsToggle,
  autoMoveSingle,
  onAutoMoveToggle,
  showPathHints,
  onPathHintsToggle,
  theme,
  onThemeChange,
  onRestartGame,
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

  return (
    <dialog ref={dialogRef} className="modal settings-modal">
      <div className="modal-header">
        <h2>Settings</h2>
        <button
          type="button"
          className="modal-close-x"
          onClick={onClose}
          aria-label="Close settings"
        >
          ✕
        </button>
      </div>

      <div className="settings-list">
        <div className="setting-item">
          <span className="setting-label">Game Mode</span>
          <div className="segmented-control">
            {(
              [
                ["vsAI", "vs AI"],
                ["twoPlayer", "2 Player"],
                ["online", "Online"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={currentGameMode === mode ? "active" : ""}
                onClick={() => onGameModeChange(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-item">
          <span className="setting-label">AI Difficulty</span>
          <div className="segmented-control">
            {(["casual", "smart", "master"] as AIDifficulty[]).map((level) => (
              <button
                key={level}
                type="button"
                className={aiDifficulty === level ? "active" : ""}
                onClick={() => onAIDifficultyChange(level)}
              >
                {level.charAt(0).toUpperCase() + level.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-item">
          <span className="setting-label">AI Pacing</span>
          <div className="segmented-control">
            {(["normal", "fast"] as AISpeed[]).map((speed) => (
              <button
                key={speed}
                type="button"
                className={aiSpeed === speed ? "active" : ""}
                onClick={() => onAISpeedChange(speed)}
              >
                {speed === "normal" ? "Normal" : "Fast"}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-item">
          <span className="setting-label">Theme</span>
          <div className="segmented-control">
            {(["system", "dark", "light"] as ThemePreference[]).map((opt) => (
              <button
                key={opt}
                type="button"
                className={theme === opt ? "active" : ""}
                onClick={() => onThemeChange(opt)}
              >
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-item">
          <label htmlFor="soundToggle" className="setting-label">
            Sound Effects
          </label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              id="soundToggle"
              checked={soundEnabled}
              onChange={(e) => onSoundToggle(e.target.checked)}
            />
            <span className="slider" />
          </label>
        </div>

        <div className="setting-item">
          <label htmlFor="hapticsToggle" className="setting-label">
            Haptic Feedback
          </label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              id="hapticsToggle"
              checked={hapticsEnabled}
              onChange={(e) => onHapticsToggle(e.target.checked)}
            />
            <span className="slider" />
          </label>
        </div>

        <div className="setting-item">
          <label htmlFor="autoMoveToggle" className="setting-label">
            Auto-move Single Option
          </label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              id="autoMoveToggle"
              checked={autoMoveSingle}
              onChange={(e) => onAutoMoveToggle(e.target.checked)}
            />
            <span className="slider" />
          </label>
        </div>

        <div className="setting-item">
          <label htmlFor="pathHintsToggle" className="setting-label">
            Board Direction Arrows
          </label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              id="pathHintsToggle"
              checked={showPathHints}
              onChange={(e) => onPathHintsToggle(e.target.checked)}
            />
            <span className="slider" />
          </label>
        </div>

        <div className="setting-item">
          <label htmlFor="SaveStateToggle" className="setting-label">
            Save Match Progress
          </label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              id="SaveStateToggle"
              checked={currentShouldPersistState}
              onChange={(e) => onGameStateChange(e.target.checked)}
            />
            <span className="slider" />
          </label>
        </div>
      </div>

      <div className="modal-actions">
        <button
          type="button"
          className="secondary-btn"
          onClick={() => {
            onRestartGame();
            onClose();
          }}
        >
          Restart Game
        </button>
        <button
          type="button"
          className="primary-btn"
          onClick={onClose}
          autoFocus
        >
          Done
        </button>
      </div>
    </dialog>
  );
};

export default SettingsModal;
