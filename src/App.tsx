import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { chooseAIMove } from "./aiLogic";
import Board from "./components/Board";
import GameInfo from "./components/GameInfo";
import {
  calculateValidMoves,
  determineNextStateAfterMove,
  getCellProperties,
  getPlayerOutboundPath,
  initializeGameState,
  rollDie,
} from "./gameLogic";
import { extractRemoteSnapshot, gameReducer } from "./gameReducer";
import {
  AIDifficulty,
  AISpeed,
  CellFxEvent,
  DebugTransitionEntry,
  GameState,
  LifetimeStats,
  Move,
  OnlineRole,
  ThemePreference,
} from "./gameTypes";
import {
  vibrateCapture,
  vibrateDice,
  vibrateExit,
  vibrateRosette,
  vibrateStep,
  vibrateWin,
} from "./haptics";
import {
  getRoomIdFromUrl,
  RoomConnectionStatus,
  setRoomIdInUrl,
  UrRoomClient,
} from "./onlineClient";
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

const DebugPanel = lazy(() => import("./components/DebugPanel"));
const GameOverModal = lazy(() => import("./components/GameOverModal"));
const OnlineModal = lazy(() => import("./components/OnlineModal"));
const PWABadge = lazy(() => import("./PWABadge"));
const RulesModal = lazy(() => import("./components/RulesModal"));
const SettingsModal = lazy(() => import("./components/SettingsModal"));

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
    history: Array.isArray(rec.history)
      ? (rec.history as GameState["history"])
      : [],
    stats:
      typeof rec.stats === "object" && rec.stats !== null
        ? (rec.stats as GameState["stats"])
        : fallback.stats,
  };
}

function loadInitialGameState(): GameState {
  const initial = initializeGameState("black");
  if (getRoomIdFromUrl()) {
    return { ...initial, gameMode: "online" };
  }
  try {
    const jsonString = localStorage.getItem(GAME_STATE_KEY);
    if (jsonString !== null) {
      const parsed: unknown = JSON.parse(jsonString);
      return hydrateGameState(parsed, initial);
    }
  } catch {
    // Fall back to fresh game state
  }
  return initial;
}

function App() {
  const [gameState, dispatch] = useReducer(
    gameReducer,
    undefined,
    loadInitialGameState,
  );
  const [animatingStepIndex, setAnimatingStepIndex] = useState(0);
  const [keyboardMoveIndex, setKeyboardMoveIndex] = useState<number | null>(
    null,
  );
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isGameOverModalOpen, setIsGameOverModalOpen] = useState(false);
  const [isOnlineModalOpen, setIsOnlineModalOpen] = useState(false);
  const [lifetimeStats, setLifetimeStats] =
    useState<LifetimeStats>(loadLifetimeStats);
  const [theme, setTheme] = useState<ThemePreference>(loadThemePreference);
  const [forcedRoll, setForcedRoll] = useState<number | null>(null);
  const [debugLog, setDebugLog] = useState<DebugTransitionEntry[]>([]);
  const [cellFx, setCellFx] = useState<CellFxEvent | null>(null);

  const [roomId, setRoomId] = useState<string | null>(getRoomIdFromUrl);
  const [isRoomCreator, setIsRoomCreator] = useState(false);
  const [roomStatus, setRoomStatus] =
    useState<RoomConnectionStatus>("disconnected");
  const [onlineRole, setOnlineRole] = useState<OnlineRole | null>(null);
  const [playersConnected, setPlayersConnected] = useState(0);

  const rollCounterRef = useRef(0);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const forcedRollRef = useRef<number | null>(null);
  forcedRollRef.current = forcedRoll;
  const roomClientRef = useRef<UrRoomClient | null>(null);
  const pendingBroadcastRef = useRef(false);
  const fxCounterRef = useRef(0);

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

  // WebRTC P2P room lifecycle
  useEffect(() => {
    if (!roomId) {
      roomClientRef.current?.disconnect();
      roomClientRef.current = null;
      setRoomStatus("disconnected");
      setOnlineRole(null);
      setPlayersConnected(0);
      return;
    }

    setRoomIdInUrl(roomId);
    const client = new UrRoomClient(roomId, isRoomCreator, {
      onStatusChange: (nextStatus) => setRoomStatus(nextStatus),
      onRoomInfo: (info) => {
        setOnlineRole(info.role);
        setPlayersConnected(info.playersConnected);
        if (info.snapshot) {
          dispatch({ type: "SYNC_REMOTE_STATE", snapshot: info.snapshot });
        }
      },
      onRemoteState: (snapshot, isRematch) => {
        if (isRematch) {
          setIsGameOverModalOpen(false);
        }
        dispatch({ type: "SYNC_REMOTE_STATE", snapshot });
      },
      getSnapshot: () => extractRemoteSnapshot(gameStateRef.current),
    });

    roomClientRef.current = client;
    void client.connect();

    return () => {
      client.disconnect();
      if (roomClientRef.current === client) {
        roomClientRef.current = null;
      }
    };
  }, [roomId, isRoomCreator]);

  // Broadcast settled online state changes initiated locally
  useEffect(() => {
    if (
      gameState.gameMode === "online" &&
      pendingBroadcastRef.current &&
      gameState.status !== "animating" &&
      roomClientRef.current
    ) {
      pendingBroadcastRef.current = false;
      roomClientRef.current.sendState(extractRemoteSnapshot(gameState));
    }
  }, [gameState]);

  const startNewGame = useCallback(
    (mode?: GameState["gameMode"], aiDifficulty?: AIDifficulty) => {
      setIsGameOverModalOpen(false);
      setKeyboardMoveIndex(null);
      setAnimatingStepIndex(0);
      setCellFx(null);

      const targetMode = mode ?? gameStateRef.current.gameMode;
      if (targetMode !== "online" && roomId) {
        setRoomId(null);
        setRoomIdInUrl(null);
      }

      dispatch({
        type: "NEW_GAME",
        gameMode: targetMode,
        aiDifficulty,
      });

      if (targetMode === "online" && roomClientRef.current) {
        const fresh = initializeGameState("black");
        roomClientRef.current.sendState(
          extractRemoteSnapshot({ ...fresh, gameMode: "online" }),
          true,
        );
      }
    },
    [roomId],
  );

  const handleJoinRoom = useCallback(
    (nextRoomId: string, isCreator: boolean) => {
      setIsGameOverModalOpen(false);
      setKeyboardMoveIndex(null);
      setAnimatingStepIndex(0);
      setIsRoomCreator(isCreator);
      dispatch({ type: "NEW_GAME", gameMode: "online" });
      setRoomId(nextRoomId);
    },
    [],
  );

  const handleLeaveRoom = useCallback(() => {
    setRoomId(null);
    setRoomIdInUrl(null);
    dispatch({ type: "NEW_GAME", gameMode: "vsAI" });
    setIsOnlineModalOpen(false);
  }, []);

  const handleRollDice = useCallback(() => {
    const current = gameStateRef.current;
    if (current.status !== "rolling") return;
    if (current.gameMode === "vsAI" && current.currentPlayer !== "black") {
      return;
    }
    if (current.gameMode === "online" && onlineRole !== current.currentPlayer) {
      return;
    }

    if (current.soundEnabled) {
      playDiceRoll();
    }
    if (current.hapticsEnabled) {
      vibrateDice();
    }

    const roll = rollWithDebugOverride();
    rollCounterRef.current += 1;
    const rollId = rollCounterRef.current;
    const validMoves = calculateValidMoves({ ...current, diceRoll: roll });
    setKeyboardMoveIndex(validMoves.length > 0 ? 0 : null);

    if (validMoves.length === 0 && current.soundEnabled) {
      setTimeout(() => playBlocked(), 140);
    }

    if (current.gameMode === "online") {
      pendingBroadcastRef.current = true;
    }

    dispatch({ type: "ROLL_HUMAN", roll, rollId });
  }, [onlineRole, rollWithDebugOverride]);

  const handleSelectMove = useCallback(
    (move: Move) => {
      const current = gameStateRef.current;
      if (current.status !== "moving") return;
      if (
        current.gameMode === "online" &&
        onlineRole !== current.currentPlayer
      ) {
        return;
      }

      setKeyboardMoveIndex(null);
      setAnimatingStepIndex(0);

      if (current.gameMode === "online") {
        pendingBroadcastRef.current = true;
      }

      dispatch({ type: "SELECT_MOVE", move });
    },
    [onlineRole],
  );

  const handleUndoMove = useCallback(() => {
    dispatch({ type: "UNDO_MOVE" });
    setKeyboardMoveIndex(null);
  }, []);

  const handleRollDiceRef = useRef(handleRollDice);
  handleRollDiceRef.current = handleRollDice;

  useEffect(() => {
    return registerGameWebMcpTools({
      getState: () => gameStateRef.current,
      rollDice: () => handleRollDiceRef.current(),
      selectMove: handleSelectMove,
      newGame: (options) => {
        startNewGame(options?.gameMode, options?.aiDifficulty);
      },
    });
  }, [handleSelectMove, startNewGame]);

  // Auto-move when human has exactly one legal move and option is enabled
  useEffect(() => {
    const canAutoMove =
      gameState.autoMoveSingle &&
      gameState.status === "moving" &&
      gameState.validMoves.length === 1 &&
      (gameState.gameMode === "twoPlayer" ||
        (gameState.gameMode === "vsAI" &&
          gameState.currentPlayer === "black") ||
        (gameState.gameMode === "online" &&
          onlineRole === gameState.currentPlayer));

    if (!canAutoMove) return;

    const onlyMove = gameState.validMoves[0];
    const timer = setTimeout(() => {
      handleSelectMove(onlyMove);
    }, 320);
    return () => clearTimeout(timer);
  }, [
    gameState.autoMoveSingle,
    gameState.status,
    gameState.validMoves,
    gameState.currentPlayer,
    gameState.gameMode,
    onlineRole,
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

      dispatch({ type: "AI_ROLLED", roll, rollId });
    }, thinkDelay);

    return () => clearTimeout(thinkTimeout);
  }, [
    gameState.gameMode,
    gameState.status,
    gameState.aiSpeed,
    rollWithDebugOverride,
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

      if (current.validMoves.length === 0) {
        if (current.soundEnabled) {
          playBlocked();
        }
        dispatch({ type: "AI_COMMIT_MOVE", move: null });
        return;
      }

      const chosenMove = chooseAIMove(
        current.validMoves,
        current,
        current.aiDifficulty,
      );

      setAnimatingStepIndex(0);
      dispatch({ type: "AI_COMMIT_MOVE", move: chosenMove });
    }, rollRevealDelay);

    return () => clearTimeout(moveTimeout);
  }, [gameState.gameMode, gameState.status, gameState.aiSpeed]);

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
      if (gameState.hapticsEnabled) {
        vibrateStep();
      }
      const stepTimer = setTimeout(() => {
        setAnimatingStepIndex((idx) => idx + 1);
      }, stepMs);
      return () => clearTimeout(stepTimer);
    }

    if (gameState.soundEnabled) {
      playStep(animatingStepIndex);
    }
    if (gameState.hapticsEnabled) {
      vibrateStep();
    }

    const finishTimer = setTimeout(() => {
      const current = gameStateRef.current;
      if (current.status !== "animating" || current.animatingPieceId === null) {
        return;
      }

      const animatedPiece = current.pieces.find(
        (p) => p.id === current.animatingPieceId,
      );

      if (animatedPiece) {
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

        const nextStateInfo = determineNextStateAfterMove(
          current,
          resolvedMove,
        );

        if (current.soundEnabled) {
          if (nextStateInfo.winner) {
            if (
              current.gameMode === "vsAI" &&
              nextStateInfo.winner === "white"
            ) {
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

        if (current.hapticsEnabled) {
          if (nextStateInfo.winner) {
            vibrateWin();
          } else if (resolvedMove.takesPieceId !== undefined) {
            vibrateCapture();
          } else if (resolvedMove.isRosette) {
            vibrateRosette();
          } else if (resolvedMove.isExit) {
            vibrateExit();
          }
        }

        if (resolvedMove.takesPieceId !== undefined) {
          fxCounterRef.current += 1;
          setCellFx({
            id: fxCounterRef.current,
            type: "capture",
            position: resolvedMove.endPosition,
          });
        } else if (resolvedMove.isRosette) {
          fxCounterRef.current += 1;
          setCellFx({
            id: fxCounterRef.current,
            type: "rosette",
            position: resolvedMove.endPosition,
          });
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
                localStorage.setItem(
                  LIFETIME_STATS_KEY,
                  JSON.stringify(updated),
                );
              } catch {
                // Ignore storage errors
              }
              return updated;
            });
          }
          setTimeout(() => setIsGameOverModalOpen(true), 240);
        }
      }

      dispatch({ type: "FINISH_ANIMATION" });
    }, stepMs + 35);

    return () => clearTimeout(finishTimer);
  }, [
    gameState.status,
    gameState.animatingPieceId,
    gameState.animationPath.length,
    gameState.aiSpeed,
    gameState.soundEnabled,
    gameState.hapticsEnabled,
    animatingStepIndex,
  ]);

  // Clear transient capture/rosette cell effect
  useEffect(() => {
    if (!cellFx) return;
    const timer = setTimeout(() => setCellFx(null), 650);
    return () => clearTimeout(timer);
  }, [cellFx]);

  // Persist game state when enabled (local modes only)
  useEffect(() => {
    if (gameState.shouldPersistState && gameState.gameMode !== "online") {
      try {
        localStorage.setItem(GAME_STATE_KEY, JSON.stringify(gameState));
      } catch {
        // Ignore storage errors
      }
    }
  }, [gameState]);

  const canUndo =
    gameState.gameMode !== "online" &&
    gameState.history.length > 0 &&
    gameState.status !== "animating" &&
    gameState.status !== "ai_thinking" &&
    gameState.status !== "ai_rolled";

  // Keyboard shortcuts for rolling, selecting moves, and undo
  useEffect(() => {
    const anyModalOpen =
      isRulesModalOpen ||
      isSettingsModalOpen ||
      isGameOverModalOpen ||
      isOnlineModalOpen;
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

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        if (canUndo) {
          event.preventDefault();
          handleUndoMove();
        }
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
    isOnlineModalOpen,
    gameState.status,
    gameState.validMoves,
    keyboardMoveIndex,
    canUndo,
    handleUndoMove,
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

  const modeBadge =
    gameState.gameMode === "vsAI"
      ? `vs AI (${gameState.aiDifficulty})`
      : gameState.gameMode === "online"
        ? roomId
          ? `Room ${roomId}${onlineRole ? ` · ${onlineRole}` : ""}`
          : "Online"
        : "Two Players";

  return (
    <div className="App">
      <header className="top-bar">
        <div className="brand-block">
          <h1>Royal Game of Ur</h1>
          <span className="brand-subtitle">{modeBadge}</span>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="icon-button"
            disabled={!canUndo}
            onClick={handleUndoMove}
            title="Undo last move (Ctrl+Z)"
            aria-label="Undo last move"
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
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
            </svg>
          </button>

          <button
            type="button"
            className={`icon-button ${roomId ? "is-online-active" : ""}`}
            onClick={() => setIsOnlineModalOpen(true)}
            title="Online Room (P2P WebRTC)"
            aria-label="Online Room"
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
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={() =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { soundEnabled: !gameState.soundEnabled },
              })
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
          onlineRole={onlineRole}
          cellFx={cellFx}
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
        <span>·</span>
        <span>Ctrl/⌘+Z: Undo</span>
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
              setIsSettingsModalOpen(false);
              if (mode === "online") {
                setIsOnlineModalOpen(true);
              } else {
                startNewGame(mode);
              }
            }}
            currentShouldPersistState={gameState.shouldPersistState}
            onGameStateChange={(shouldPersistState) => {
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { shouldPersistState },
              });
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
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { aiDifficulty },
              })
            }
            aiSpeed={gameState.aiSpeed}
            onAISpeedChange={(aiSpeed: AISpeed) =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { aiSpeed },
              })
            }
            soundEnabled={gameState.soundEnabled}
            onSoundToggle={(soundEnabled) =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { soundEnabled },
              })
            }
            hapticsEnabled={gameState.hapticsEnabled}
            onHapticsToggle={(hapticsEnabled) =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { hapticsEnabled },
              })
            }
            autoMoveSingle={gameState.autoMoveSingle}
            onAutoMoveToggle={(autoMoveSingle) =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { autoMoveSingle },
              })
            }
            showPathHints={gameState.showPathHints}
            onPathHintsToggle={(showPathHints) =>
              dispatch({
                type: "UPDATE_SETTINGS",
                patch: { showPathHints },
              })
            }
            theme={theme}
            onThemeChange={setTheme}
            onRestartGame={() => startNewGame()}
          />
        )}

        {isOnlineModalOpen && (
          <OnlineModal
            isOpen={isOnlineModalOpen}
            onClose={() => setIsOnlineModalOpen(false)}
            roomId={roomId}
            connectionStatus={roomStatus}
            onlineRole={onlineRole}
            playersConnected={playersConnected}
            onJoinRoom={handleJoinRoom}
            onLeaveRoom={handleLeaveRoom}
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
