import {
  applyMove,
  calculateValidMoves,
  determineNextStateAfterMove,
  getCellProperties,
  getPlayerOutboundPath,
  initializeGameState,
} from "./gameLogic.ts";
import type {
  AIDifficulty,
  GameSnapshot,
  GameState,
  Move,
  Position,
  RemoteGameSnapshot,
} from "./gameTypes.ts";

export type GameSettingsPatch = Partial<
  Pick<
    GameState,
    | "aiDifficulty"
    | "aiSpeed"
    | "soundEnabled"
    | "hapticsEnabled"
    | "autoMoveSingle"
    | "showPathHints"
    | "shouldPersistState"
  >
>;

export type GameAction =
  | { type: "ROLL_HUMAN"; roll: number; rollId: number }
  | { type: "SELECT_MOVE"; move: Move }
  | { type: "AI_ROLLED"; roll: number; rollId: number }
  | { type: "AI_COMMIT_MOVE"; move: Move | null }
  | { type: "FINISH_ANIMATION" }
  | { type: "UNDO_MOVE" }
  | {
      type: "NEW_GAME";
      gameMode?: GameState["gameMode"];
      aiDifficulty?: AIDifficulty;
    }
  | { type: "UPDATE_SETTINGS"; patch: GameSettingsPatch }
  | { type: "SYNC_REMOTE_STATE"; snapshot: RemoteGameSnapshot };

const MAX_UNDO_HISTORY = 30;

function cloneStacks(stacks: GameState["stacks"]): GameState["stacks"] {
  const cloned: GameState["stacks"] = {};
  for (const key of Object.keys(stacks)) {
    const pos = key as Position;
    const entry = stacks[pos];
    if (entry) {
      cloned[pos] = {
        owner: entry.owner,
        pieces: entry.pieces.map((p) => ({ ...p })),
      };
    }
  }
  return cloned;
}

function createSnapshot(state: GameState): GameSnapshot {
  return {
    pieces: state.pieces.map((p) => ({ ...p })),
    stacks: cloneStacks(state.stacks),
    currentPlayer: state.currentPlayer,
    diceRoll: state.diceRoll,
    validMoves: state.validMoves.map((m) => ({ ...m })),
    stats: {
      turns: state.stats.turns,
      captures: { ...state.stats.captures },
      rosettes: { ...state.stats.rosettes },
    },
    lastMove: state.lastMove
      ? { ...state.lastMove, path: [...state.lastMove.path] }
      : null,
  };
}

/**
 * Extracts the serializable board/turn snapshot used to sync online peers.
 */
export function extractRemoteSnapshot(state: GameState): RemoteGameSnapshot {
  return {
    pieces: state.pieces.map((p) => ({ ...p })),
    stacks: cloneStacks(state.stacks),
    currentPlayer: state.currentPlayer,
    diceRoll: state.diceRoll,
    validMoves: state.validMoves.map((m) => ({ ...m })),
    status: state.status === "animating" ? "rolling" : state.status,
    winner: state.winner,
    message: state.message,
    lastMove: state.lastMove
      ? { ...state.lastMove, path: [...state.lastMove.path] }
      : null,
    lastRoll: state.lastRoll ? { ...state.lastRoll } : null,
    eventBanner: state.eventBanner ? { ...state.eventBanner } : null,
    stats: {
      turns: state.stats.turns,
      captures: { ...state.stats.captures },
      rosettes: { ...state.stats.rosettes },
    },
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "ROLL_HUMAN": {
      if (state.status !== "rolling") return state;
      if (state.gameMode === "vsAI" && state.currentPlayer !== "black") {
        return state;
      }

      const validMoves = calculateValidMoves({
        ...state,
        diceRoll: action.roll,
      });

      if (validMoves.length === 0) {
        const nextPlayer = state.currentPlayer === "black" ? "white" : "black";
        const nextStatus =
          state.gameMode === "vsAI" && nextPlayer === "white"
            ? "ai_thinking"
            : "rolling";

        return {
          ...state,
          diceRoll: null,
          validMoves: [],
          status: nextStatus,
          currentPlayer: nextPlayer,
          lastRoll: {
            player: state.currentPlayer,
            value: action.roll,
            id: action.rollId,
          },
          eventBanner: {
            id: Date.now(),
            text: `Rolled ${action.roll} — no legal moves`,
            kind: "blocked",
          },
          message: `Rolled ${action.roll}. No valid moves. ${nextPlayer === "black" ? "Black" : "White"}'s turn.`,
        };
      }

      return {
        ...state,
        diceRoll: action.roll,
        validMoves,
        status: "moving",
        lastRoll: {
          player: state.currentPlayer,
          value: action.roll,
          id: action.rollId,
        },
        eventBanner: null,
        message: `Rolled ${action.roll}. Choose a highlighted piece.`,
      };
    }

    case "SELECT_MOVE": {
      if (state.status !== "moving" || action.move.pieceId < 0) {
        return state;
      }
      const piece = state.pieces.find((p) => p.id === action.move.pieceId);
      if (!piece || piece.player !== state.currentPlayer) {
        return state;
      }

      const nextHistory =
        state.gameMode === "online"
          ? state.history
          : [...state.history, createSnapshot(state)].slice(-MAX_UNDO_HISTORY);

      const nextState = applyMove(state, action.move);
      return {
        ...nextState,
        history: nextHistory,
      };
    }

    case "AI_ROLLED": {
      if (state.gameMode !== "vsAI" || state.status !== "ai_thinking") {
        return state;
      }

      const validMoves = calculateValidMoves({
        ...state,
        diceRoll: action.roll,
        currentPlayer: "white",
      });

      return {
        ...state,
        diceRoll: action.roll,
        validMoves,
        status: "ai_rolled",
        currentPlayer: "white",
        lastRoll: {
          player: "white",
          value: action.roll,
          id: action.rollId,
        },
        message: `AI rolled ${action.roll}...`,
      };
    }

    case "AI_COMMIT_MOVE": {
      if (state.gameMode !== "vsAI" || state.status !== "ai_rolled") {
        return state;
      }

      const roll = state.diceRoll ?? 0;

      if (!action.move || state.validMoves.length === 0) {
        return {
          ...state,
          diceRoll: null,
          validMoves: [],
          status: "rolling",
          currentPlayer: "black",
          eventBanner:
            state.validMoves.length === 0
              ? {
                  id: Date.now(),
                  text: `AI rolled ${roll} — no legal moves`,
                  kind: "blocked",
                }
              : null,
          message:
            state.validMoves.length === 0
              ? `AI rolled ${roll} with no moves. Your turn.`
              : "Your turn to roll.",
        };
      }

      return applyMove(state, action.move);
    }

    case "FINISH_ANIMATION": {
      if (state.status !== "animating" || state.animatingPieceId === null) {
        return state;
      }

      const animatedPiece = state.pieces.find(
        (p) => p.id === state.animatingPieceId,
      );

      if (!animatedPiece) {
        return {
          ...state,
          status: "rolling",
          animatingPieceId: null,
          animationStartPos: null,
          animationEndPos: null,
          animationPath: [],
          pendingMove: null,
          message: `${state.currentPlayer === "black" ? "Black" : "White"} to roll.`,
        };
      }

      const resolvedMove: Move = state.pendingMove ?? {
        pieceId: animatedPiece.id,
        startPosition: state.animationStartPos!,
        endPosition: animatedPiece.position,
        isExit: animatedPiece.position === 99,
        isRosette: getCellProperties(
          animatedPiece.position,
          animatedPiece.journey ?? undefined,
        ).isRosette,
        startsReturnJourney:
          animatedPiece.journey === "return" &&
          state.animationStartPos !== null &&
          !getPlayerOutboundPath(animatedPiece.player).includes(
            state.animationStartPos,
          ),
      };

      const nextStateInfo = determineNextStateAfterMove(state, resolvedMove);

      return {
        ...state,
        ...nextStateInfo,
        animatingPieceId: null,
        animationStartPos: null,
        animationEndPos: null,
        animationPath: [],
        pendingMove: null,
      };
    }

    case "UNDO_MOVE": {
      if (state.gameMode === "online" || state.history.length === 0) {
        return state;
      }
      if (
        state.status === "animating" ||
        state.status === "ai_thinking" ||
        state.status === "ai_rolled"
      ) {
        return state;
      }

      const previous = state.history[state.history.length - 1];
      const remainingHistory = state.history.slice(0, -1);

      return {
        ...state,
        pieces: previous.pieces.map((p) => ({ ...p })),
        stacks: cloneStacks(previous.stacks),
        currentPlayer: previous.currentPlayer,
        diceRoll: previous.diceRoll,
        validMoves: previous.validMoves.map((m) => ({ ...m })),
        stats: {
          turns: previous.stats.turns,
          captures: { ...previous.stats.captures },
          rosettes: { ...previous.stats.rosettes },
        },
        lastMove: previous.lastMove
          ? { ...previous.lastMove, path: [...previous.lastMove.path] }
          : null,
        status: "moving",
        winner: null,
        animatingPieceId: null,
        animationStartPos: null,
        animationEndPos: null,
        animationPath: [],
        pendingMove: null,
        eventBanner: {
          id: Date.now(),
          text: "Move undone",
          kind: "info",
        },
        message: `Undid move. Rolled ${previous.diceRoll ?? ""}. Choose a piece.`,
        history: remainingHistory,
      };
    }

    case "NEW_GAME": {
      const fresh = initializeGameState("black");
      return {
        ...fresh,
        gameMode: action.gameMode ?? state.gameMode,
        aiDifficulty: action.aiDifficulty ?? state.aiDifficulty,
        aiSpeed: state.aiSpeed,
        soundEnabled: state.soundEnabled,
        hapticsEnabled: state.hapticsEnabled,
        autoMoveSingle: state.autoMoveSingle,
        showPathHints: state.showPathHints,
        shouldPersistState: state.shouldPersistState,
      };
    }

    case "UPDATE_SETTINGS": {
      return {
        ...state,
        ...action.patch,
      };
    }

    case "SYNC_REMOTE_STATE": {
      const snap = action.snapshot;
      return {
        ...state,
        pieces: snap.pieces.map((p) => ({ ...p })),
        stacks: cloneStacks(snap.stacks),
        currentPlayer: snap.currentPlayer,
        diceRoll: snap.diceRoll,
        validMoves: snap.validMoves.map((m) => ({ ...m })),
        status: snap.status,
        winner: snap.winner,
        message: snap.message,
        lastMove: snap.lastMove
          ? { ...snap.lastMove, path: [...snap.lastMove.path] }
          : null,
        lastRoll: snap.lastRoll ? { ...snap.lastRoll } : null,
        eventBanner: snap.eventBanner ? { ...snap.eventBanner } : null,
        stats: {
          turns: snap.stats.turns,
          captures: { ...snap.stats.captures },
          rosettes: { ...snap.stats.rosettes },
        },
        animatingPieceId: null,
        animationStartPos: null,
        animationEndPos: null,
        animationPath: [],
        pendingMove: null,
      };
    }
  }
}
