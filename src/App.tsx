import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { chooseAIMove } from "./aiLogic";
import Board from "./components/Board";
import GameInfo from "./components/GameInfo";

const DebugPanel = lazy(() => import("./components/DebugPanel"));
const GameOverModal = lazy(() => import("./components/GameOverModal"));
const PWABadge = lazy(() => import("./PWABadge"));
const RulesModal = lazy(() => import("./components/RulesModal"));
const SettingsModal = lazy(() => import("./components/SettingsModal"));

import {
  applyMove,
  calculateValidMoves,
  determineNextStateAfterMove,
  getCellProperties,
  getPlayerOutboundPath,
  initializeGameState,
  rollDie,
} from "./gameLogic";
import {
  AIDifficulty,
  AISpeed,
  DebugTransitionEntry,
  GameState,
  LifetimeStats,
  Move,
  ThemePreference,
} from "./gameTypes";
import {
  playBlocked,
  playCapture,
  playDiceRoll,
  playExit,
  playLose,
  playRosette,
  playStep,
  playWin,
} from "./sound";
import "./App.css";
import "./index.css";
import { registerGameWebMcpTools } from "./webMcp";

const GAME_STATE_KEY = "game_state";
const LIFETIME_STATS_KEY = "ur_lifetime_stats";
const THEME_KEY = "ur_theme_pref";
const IS_DEBUG = import.meta.env.VITE_DEBUG === "true";

const defaultLifetimeStats: LifetimeStats = {
  vsAIWins: 0,
  vsAILosses: 0,
  streak: 0,
  bestStreak: 0,
};

function loadLifetimeStats(): LifetimeStats {
  try {
    const raw = localStorage.getItem(LIFETIME_STATS_KEY);
    if (!raw) return defaultLifetimeStats;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null)
      return defaultLifetimeStats;
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.vsAIWins === "number" &&
      typeof rec.vsAILosses === "number" &&
      typeof rec.streak === "number" &&
      typeof rec.bestStreak === "number"
    ) {
      return {
        vsAIWins: rec.vsAIWins,
        vsAILosses: rec.vsAILosses,
        streak: rec.streak,
        bestStreak: rec.bestStreak,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return defaultLifetimeStats;
}

function loadThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "dark" || raw === "light" || raw === "system") return raw;
  } catch {
    // Ignore storage read errors
  }
  return "system";
}

function hydrateGameState(data: unknown, fallback: GameState): GameState {
  if (typeof data !== "object" || data === null) return fallback;
  const rec = data as Record<string, unknown>;

  if (
    !Array.isArray(rec.pieces) ||
    typeof rec.stacks !== "object" ||
    rec.stacks === null
  ) {
    return fallback;
  }
  if (rec.currentPlayer !== "black" && rec.currentPlayer !== "white") {
    return fallback;
  }
  if (rec.gameMode !== "vsAI" && rec.gameMode !== "twoPlayer") {
    return fallback;
  }

  const validStatuses = [
    "rolling",
    "moving",
    "ai_thinking",
    "ai_rolled",
    "game_over",
    "black_wins",
    "white_wins",
    "animating",
  ];
  if (typeof rec.status !== "string" || !validStatuses.includes(rec.status)) {
    return fallback;
  }

  const safeStatus: GameState["status"] =
    rec.status === "animating"
      ? "rolling"
      : rec.status === "ai_rolled"
        ? "ai_thinking"
        : (rec.status as GameState["status"]);

  return {
    ...fallback,
    ...(rec as Partial<GameState>),
    status: safeStatus,
    animatingPieceId: null,
    animationStartPos: null,
    animationEndPos: null,
    animationPath: [],
    pendingMove: null,
    stats:
      typeof rec.stats === "object" && rec.stats !== null
        ? (rec.stats as GameState["stats"])
        : fallback.stats,
  };
}

function useGameState(initialState: GameState) {
  const [gameState, setGameState] = useState<GameState>(() => {
    try {
      const jsonString = localStorage.getItem(GAME_STATE_KEY);
      if (jsonString !== null) {
        const parsed: unknown = JSON.parse(jsonString);
        return hydrateGameState(parsed, initialState);
      }
    } catch {
      // Fall back to fresh game state
    }
    return initialState;
  });

  return [gameState, setGameState] as const;
}

function App() {
  const [gameState, setGameState] = useGameState(initializeGameState("black"));
  const [animatingStepIndex, setAnimatingStepIndex] = useState(0);
  const [keyboardMoveIndex, setKeyboardMoveIndex] = useState<number | null>(
    null,
  );
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isGameOverModalOpen, setIsGameOverModalOpen] = useState(false);
  const [lifetimeStats, setLifetimeStats] =
    useState<LifetimeStats>(loadLifetimeStats);
  const [theme, setTheme] = useState<ThemePreference>(loadThemePreference);
  const [forcedRoll, setForcedRoll] = useState<number | null>(null);
  const [debugLog, setDebugLog] = useState<DebugTransitionEntry[]>([]);

  const rollCounterRef = useRef(0);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const forcedRollRef = useRef<number | null>(null);
  forcedRollRef.current = forcedRoll;
  const prevTransitionRef = useRef<{
    status: GameState["status"];
    player: GameState["currentPlayer"];
  }>({ status: gameState.status, player: gameState.currentPlayer });
  const debugLogIdRef = useRef(0);

  const handleForceRoll = useCallback((roll: number | null) => {
    forcedRollRef.current = roll;
    setForcedRoll(roll);
  }, []);

  const rollWithDebugOverride = useCallback((): number => {
    if (IS_DEBUG && forcedRollRef.current !== null) {
      const forced = forcedRollRef.current;
      forcedRollRef.current = null;
      setForcedRoll(null);
      return forced;
    }
    return rollDie();
  }, []);

  useEffect(() => {
    if (!IS_DEBUG) return;
    const prev = prevTransitionRef.current;
    if (
      prev.status !== gameState.status ||
      prev.player !== gameState.currentPlayer
    ) {
      debugLogIdRef.current += 1;
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      const entry: DebugTransitionEntry = {
        id: debugLogIdRef.current,
        timestamp,
        from: prev.status,
        to: gameState.status,
        player: gameState.currentPlayer,
        diceRoll: gameState.diceRoll,
        detail: gameState.message,
      };
      setDebugLog((curr) => [entry, ...curr].slice(0, 40));
      prevTransitionRef.current = {
        status: gameState.status,
        player: gameState.currentPlayer,
      };
    }
  }, [
    gameState.status,
    gameState.currentPlayer,
    gameState.diceRoll,
    gameState.message,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const startNewGame = useCallback(
    (mode?: GameState["gameMode"]) => {
      setIsGameOverModalOpen(false);
      setKeyboardMoveIndex(null);
      setAnimatingStepIndex(0);
      setGameState((prev) => ({
        ...initializeGameState("black"),
        gameMode: mode ?? prev.gameMode,
        aiDifficulty: prev.aiDifficulty,
        aiSpeed: prev.aiSpeed,
        soundEnabled: prev.soundEnabled,
        autoMoveSingle: prev.autoMoveSingle,
        showPathHints: prev.showPathHints,
        shouldPersistState: prev.shouldPersistState,
      }));
    },
    [setGameState],
  );

  const handleRollDice = useCallback(() => {
    if (gameState.status !== "rolling") return;
    if (gameState.gameMode === "vsAI" && gameState.currentPlayer !== "black") {
      return;
    }

    if (gameState.soundEnabled) {
      playDiceRoll();
    }

    const roll = rollWithDebugOverride();
    rollCounterRef.current += 1;
    const rollId = rollCounterRef.current;
    const validMoves = calculateValidMoves({ ...gameState, diceRoll: roll });
    setKeyboardMoveIndex(validMoves.length > 0 ? 0 : null);

    if (validMoves.length === 0) {
      if (gameState.soundEnabled) {
        setTimeout(() => playBlocked(), 140);
      }
      const nextPlayer =
        gameState.currentPlayer === "black" ? "white" : "black";
      const nextStatus =
        gameState.gameMode === "vsAI" && nextPlayer === "white"
          ? "ai_thinking"
          : "rolling";

      setGameState((prev) => ({
        ...prev,
        diceRoll: null,
        validMoves: [],
        status: nextStatus,
        currentPlayer: nextPlayer,
        lastRoll: { player: prev.currentPlayer, value: roll, id: rollId },
        eventBanner: {
          id: Date.now(),
          text: `Rolled ${roll} — no legal moves`,
          kind: "blocked",
        },
        message: `Rolled ${roll}. No valid moves. ${nextPlayer === "black" ? "Black" : "White"}'s turn.`,
      }));
    } else {
      setGameState((prev) => ({
        ...prev,
        diceRoll: roll,
        validMoves,
        status: "moving",
        lastRoll: { player: prev.currentPlayer, value: roll, id: rollId },
        eventBanner: null,
        message: `Rolled ${roll}. Choose a highlighted piece.`,
      }));
    }
  }, [gameState, setGameState, rollWithDebugOverride]);

  const handleSelectMove = useCallback(
    (move: Move) => {
      setKeyboardMoveIndex(null);
      setAnimatingStepIndex(0);
      setGameState((currentState) => {
        if (currentState.status !== "moving" || move.pieceId < 0) {
          return currentState;
        }
        const piece = currentState.pieces.find((p) => p.id === move.pieceId);
        if (!piece || piece.player !== currentState.currentPlayer) {
          return currentState;
        }
        return applyMove(currentState, move);
      });
    },
    [setGameState],
  );

  const handleRollDiceRef = useRef(handleRollDice);
  handleRollDiceRef.current = handleRollDice;

  useEffect(() => {
    return registerGameWebMcpTools({
      getState: () => gameStateRef.current,
      rollDice: () => handleRollDiceRef.current(),
      selectMove: handleSelectMove,
      newGame: (options) => {
        setIsGameOverModalOpen(false);
        setKeyboardMoveIndex(null);
        setAnimatingStepIndex(0);
        setGameState((prev) => ({
          ...initializeGameState("black"),
          gameMode: options?.gameMode ?? prev.gameMode,
          aiDifficulty: options?.aiDifficulty ?? prev.aiDifficulty,
          aiSpeed: prev.aiSpeed,
          soundEnabled: prev.soundEnabled,
          autoMoveSingle: prev.autoMoveSingle,
          showPathHints: prev.showPathHints,
          shouldPersistState: prev.shouldPersistState,
        }));
      },
    });
  }, [handleSelectMove, setGameState]);

  // Auto-move when human has exactly one legal move and option is enabled
  useEffect(() => {
    if (
      gameState.autoMoveSingle &&
      gameState.status === "moving" &&
      gameState.validMoves.length === 1 &&
      (gameState.currentPlayer === "black" ||
        gameState.gameMode === "twoPlayer")
    ) {
      const onlyMove = gameState.validMoves[0];
      const timer = setTimeout(() => {
        handleSelectMove(onlyMove);
      }, 320);
      return () => clearTimeout(timer);
    }
  }, [
    gameState.autoMoveSingle,
    gameState.status,
    gameState.validMoves,
    gameState.currentPlayer,
    gameState.gameMode,
    handleSelectMove,
  ]);

  // AI Phase 1: Think briefly, then roll the die and transition to "ai_rolled"
  useEffect(() => {
    if (gameState.gameMode !== "vsAI" || gameState.status !== "ai_thinking") {
      return;
    }

    const thinkDelay = gameState.aiSpeed === "fast" ? 260 : 520;
    const thinkTimeout = setTimeout(() => {
      const current = gameStateRef.current;
      if (current.gameMode !== "vsAI" || current.status !== "ai_thinking") {
        return;
      }

      const roll = rollWithDebugOverride();
      rollCounterRef.current += 1;
      const rollId = rollCounterRef.current;

      if (current.soundEnabled) {
        playDiceRoll();
      }

      const validMoves = calculateValidMoves({
        ...current,
        diceRoll: roll,
        currentPlayer: "white",
      });

      setGameState((prev) => ({
        ...prev,
        diceRoll: roll,
        validMoves,
        status: "ai_rolled",
        currentPlayer: "white",
        lastRoll: { player: "white", value: roll, id: rollId },
        message: `AI rolled ${roll}...`,
      }));
    }, thinkDelay);

    return () => clearTimeout(thinkTimeout);
  }, [
    gameState.gameMode,
    gameState.status,
    gameState.aiSpeed,
    rollWithDebugOverride,
    setGameState,
  ]);

  // AI Phase 2: After revealing the roll, choose and apply a move (or pass turn)
  useEffect(() => {
    if (gameState.gameMode !== "vsAI" || gameState.status !== "ai_rolled") {
      return;
    }

    const rollRevealDelay = gameState.aiSpeed === "fast" ? 260 : 500;
    const moveTimeout = setTimeout(() => {
      const current = gameStateRef.current;
      if (current.gameMode !== "vsAI" || current.status !== "ai_rolled") {
        return;
      }

      const roll = current.diceRoll ?? 0;

      if (current.validMoves.length === 0) {
        if (current.soundEnabled) {
          playBlocked();
        }
        setGameState((prev) => ({
          ...prev,
          diceRoll: null,
          validMoves: [],
          status: "rolling",
          currentPlayer: "black",
          eventBanner: {
            id: Date.now(),
            text: `AI rolled ${roll} — no legal moves`,
            kind: "blocked",
          },
          message: `AI rolled ${roll} with no moves. Your turn.`,
        }));
        return;
      }

      const chosenMove = chooseAIMove(
        current.validMoves,
        current,
        current.aiDifficulty,
      );

      if (!chosenMove) {
        setGameState((prev) => ({
          ...prev,
          diceRoll: null,
          validMoves: [],
          status: "rolling",
          currentPlayer: "black",
          message: "Your turn to roll.",
        }));
        return;
      }

      setAnimatingStepIndex(0);
      setGameState((prev) => applyMove(prev, chosenMove));
    }, rollRevealDelay);

    return () => clearTimeout(moveTimeout);
  }, [gameState.gameMode, gameState.status, gameState.aiSpeed, setGameState]);

  // Step-by-step hop animation & post-move resolution
  useEffect(() => {
    if (
      gameState.status !== "animating" ||
      gameState.animatingPieceId === null
    ) {
      return;
    }

    const totalSteps = Math.max(1, gameState.animationPath.length);
    const stepMs = gameState.aiSpeed === "fast" ? 90 : 135;

    if (animatingStepIndex < totalSteps - 1) {
      if (gameState.soundEnabled) {
        playStep(animatingStepIndex);
      }
      const stepTimer = setTimeout(() => {
        setAnimatingStepIndex((idx) => idx + 1);
      }, stepMs);
      return () => clearTimeout(stepTimer);
    }

    if (gameState.soundEnabled) {
      playStep(animatingStepIndex);
    }

    const finishTimer = setTimeout(() => {
      const current = gameStateRef.current;
      if (current.status !== "animating" || current.animatingPieceId === null) {
        return;
      }

      const animatedPiece = current.pieces.find(
        (p) => p.id === current.animatingPieceId,
      );

      if (!animatedPiece) {
        setGameState((prev) => ({
          ...prev,
          status: "rolling",
          animatingPieceId: null,
          animationStartPos: null,
          animationEndPos: null,
          animationPath: [],
          pendingMove: null,
          message: `${prev.currentPlayer === "black" ? "Black" : "White"} to roll.`,
        }));
        return;
      }

      const resolvedMove: Move = current.pendingMove ?? {
        pieceId: animatedPiece.id,
        startPosition: current.animationStartPos!,
        endPosition: animatedPiece.position,
        isExit: animatedPiece.position === 99,
        isRosette: getCellProperties(
          animatedPiece.position,
          animatedPiece.journey ?? undefined,
        ).isRosette,
        startsReturnJourney:
          animatedPiece.journey === "return" &&
          current.animationStartPos !== null &&
          !getPlayerOutboundPath(animatedPiece.player).includes(
            current.animationStartPos,
          ),
      };

      const nextStateInfo = determineNextStateAfterMove(current, resolvedMove);

      if (current.soundEnabled) {
        if (nextStateInfo.winner) {
          if (current.gameMode === "vsAI" && nextStateInfo.winner === "white") {
            playLose();
          } else {
            playWin();
          }
        } else if (resolvedMove.takesPieceId !== undefined) {
          playCapture();
        } else if (resolvedMove.isRosette) {
          playRosette();
        } else if (resolvedMove.isExit) {
          playExit();
        }
      }

      if (nextStateInfo.winner) {
        if (current.gameMode === "vsAI") {
          const didPlayerWin = nextStateInfo.winner === "black";
          setLifetimeStats((curr) => {
            const nextStreak = didPlayerWin ? curr.streak + 1 : 0;
            const updated: LifetimeStats = {
              vsAIWins: curr.vsAIWins + (didPlayerWin ? 1 : 0),
              vsAILosses: curr.vsAILosses + (didPlayerWin ? 0 : 1),
              streak: nextStreak,
              bestStreak: Math.max(curr.bestStreak, nextStreak),
            };
            try {
              localStorage.setItem(LIFETIME_STATS_KEY, JSON.stringify(updated));
            } catch {
              // Ignore storage errors
            }
            return updated;
          });
        }
        setTimeout(() => setIsGameOverModalOpen(true), 240);
      }

      setGameState((prev) => ({
        ...prev,
        ...nextStateInfo,
        animatingPieceId: null,
        animationStartPos: null,
        animationEndPos: null,
        animationPath: [],
        pendingMove: null,
      }));
    }, stepMs + 35);

    return () => clearTimeout(finishTimer);
  }, [
    gameState.status,
    gameState.animatingPieceId,
    gameState.animationPath.length,
    gameState.aiSpeed,
    gameState.soundEnabled,
    animatingStepIndex,
    setGameState,
  ]);

  // Persist game state when enabled
  useEffect(() => {
    if (gameState.shouldPersistState) {
      try {
        localStorage.setItem(GAME_STATE_KEY, JSON.stringify(gameState));
      } catch {
        // Ignore storage errors
      }
    }
  }, [gameState]);

  // Keyboard shortcuts for rolling and selecting moves
  useEffect(() => {
    const anyModalOpen =
      isRulesModalOpen || isSettingsModalOpen || isGameOverModalOpen;
    if (anyModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (event.code === "Space" && gameState.status === "rolling") {
        event.preventDefault();
        handleRollDice();
        return;
      }

      if (gameState.status === "moving" && gameState.validMoves.length > 0) {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          setKeyboardMoveIndex((prev) =>
            prev === null ? 0 : (prev + 1) % gameState.validMoves.length,
          );
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          setKeyboardMoveIndex((prev) =>
            prev === null
              ? gameState.validMoves.length - 1
              : (prev - 1 + gameState.validMoves.length) %
                gameState.validMoves.length,
          );
        } else if (event.key >= "1" && event.key <= "7") {
          const idx = parseInt(event.key, 10) - 1;
          if (idx < gameState.validMoves.length) {
            event.preventDefault();
            handleSelectMove(gameState.validMoves[idx]);
          }
        } else if (event.key === "Enter" && keyboardMoveIndex !== null) {
          const chosen = gameState.validMoves[keyboardMoveIndex];
          if (chosen) {
            event.preventDefault();
            handleSelectMove(chosen);
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isRulesModalOpen,
    isSettingsModalOpen,
    isGameOverModalOpen,
    gameState.status,
    gameState.validMoves,
    keyboardMoveIndex,
    handleRollDice,
    handleSelectMove,
  ]);

  const keyboardSelectedMove =
    gameState.status === "moving" &&
    keyboardMoveIndex !== null &&
    gameState.validMoves[keyboardMoveIndex]
      ? gameState.validMoves[keyboardMoveIndex]
      : null;

  const showGameOver =
    gameState.status === "black_wins" || gameState.status === "white_wins";

  return (
    <div className="App">
      <header className="top-bar">
        <div className="brand-block">
          <h1>Royal Game of Ur</h1>
          <span className="brand-subtitle">
            {gameState.gameMode === "vsAI"
              ? `vs AI (${gameState.aiDifficulty})`
              : "Two Players"}
          </span>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="icon-button"
            onClick={() =>
              setGameState((prev) => ({
                ...prev,
                soundEnabled: !prev.soundEnabled,
              }))
            }
            title={gameState.soundEnabled ? "Mute sound" : "Enable sound"}
            aria-label={gameState.soundEnabled ? "Mute sound" : "Enable sound"}
          >
            {gameState.soundEnabled ? (
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={() => setIsRulesModalOpen(true)}
            title="Game Rules"
            aria-label="Game Rules"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={() => setIsSettingsModalOpen(true)}
            title="Settings"
            aria-label="Settings"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      <main className="game-main">
        <GameInfo
          currentPlayer={gameState.currentPlayer}
          message={gameState.message}
          status={gameState.status}
          winner={gameState.winner}
          gameMode={gameState.gameMode}
          eventBanner={gameState.eventBanner}
        />

        <Board
          gameState={gameState}
          animatingStepIndex={animatingStepIndex}
          keyboardSelectedMove={keyboardSelectedMove}
          onSelectMove={handleSelectMove}
          handleRollDice={handleRollDice}
        />

        {showGameOver && (
          <div className="post-game-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => startNewGame()}
            >
              New Game
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setIsGameOverModalOpen(true)}
            >
              Match Summary
            </button>
          </div>
        )}
      </main>

      <footer className="keyboard-hint" aria-hidden="true">
        <span>Space: Roll</span>
        <span>·</span>
        <span>←/→ or 1–7: Select piece</span>
        <span>·</span>
        <span>Enter: Move</span>
      </footer>

      <Suspense fallback={null}>
        {isRulesModalOpen && (
          <RulesModal
            isOpen={isRulesModalOpen}
            onClose={() => setIsRulesModalOpen(false)}
          />
        )}

        {isSettingsModalOpen && (
          <SettingsModal
            isOpen={isSettingsModalOpen}
            onClose={() => setIsSettingsModalOpen(false)}
            currentGameMode={gameState.gameMode}
            onGameModeChange={(mode) => {
              startNewGame(mode);
              setIsSettingsModalOpen(false);
            }}
            currentShouldPersistState={gameState.shouldPersistState}
            onGameStateChange={(shouldPersistState) => {
              setGameState((prev) => ({ ...prev, shouldPersistState }));
              if (!shouldPersistState) {
                try {
                  localStorage.removeItem(GAME_STATE_KEY);
                } catch {
                  // Ignore storage errors
                }
              }
            }}
            aiDifficulty={gameState.aiDifficulty}
            onAIDifficultyChange={(aiDifficulty: AIDifficulty) =>
              setGameState((prev) => ({ ...prev, aiDifficulty }))
            }
            aiSpeed={gameState.aiSpeed}
            onAISpeedChange={(aiSpeed: AISpeed) =>
              setGameState((prev) => ({ ...prev, aiSpeed }))
            }
            soundEnabled={gameState.soundEnabled}
            onSoundToggle={(soundEnabled) =>
              setGameState((prev) => ({ ...prev, soundEnabled }))
            }
            autoMoveSingle={gameState.autoMoveSingle}
            onAutoMoveToggle={(autoMoveSingle) =>
              setGameState((prev) => ({ ...prev, autoMoveSingle }))
            }
            showPathHints={gameState.showPathHints}
            onPathHintsToggle={(showPathHints) =>
              setGameState((prev) => ({ ...prev, showPathHints }))
            }
            theme={theme}
            onThemeChange={setTheme}
            onRestartGame={() => startNewGame()}
          />
        )}

        {isGameOverModalOpen && (
          <GameOverModal
            isOpen={isGameOverModalOpen}
            winner={gameState.winner}
            gameMode={gameState.gameMode}
            stats={gameState.stats}
            lifetimeStats={lifetimeStats}
            onPlayAgain={() => startNewGame()}
            onClose={() => setIsGameOverModalOpen(false)}
          />
        )}

        {IS_DEBUG && (
          <DebugPanel
            gameState={gameState}
            animatingStepIndex={animatingStepIndex}
            forcedRoll={forcedRoll}
            onForceRoll={handleForceRoll}
            debugLog={debugLog}
            onClearLog={() => setDebugLog([])}
            onResetGame={() => startNewGame()}
          />
        )}

        <PWABadge />
      </Suspense>
    </div>
  );
}

export default App;
