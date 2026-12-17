import type { AIDifficulty, GameState, Move } from "./gameTypes.ts";

interface JsonSchemaProperty {
  type: string;
  description?: string;
  enum?: readonly string[];
}

interface WebMcpToolDefinition<TInput extends Record<string, unknown>> {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, JsonSchemaProperty>;
    required?: readonly string[];
  };
  execute: (input: TInput) => Promise<string> | string;
}

interface ModelContextContainer {
  registerTool: <TInput extends Record<string, unknown>>(
    tool: WebMcpToolDefinition<TInput>,
  ) => void;
  unregisterTool?: (name: string) => void;
}

export interface WebMcpHandlers {
  getState: () => GameState;
  rollDice: () => void;
  selectMove: (move: Move) => void;
  newGame: (options?: {
    gameMode?: GameState["gameMode"];
    aiDifficulty?: AIDifficulty;
  }) => void;
}

function getModelContext(): ModelContextContainer | null {
  if (typeof document !== "undefined") {
    const docWithMc = document as Document & {
      modelContext?: ModelContextContainer;
    };
    if (docWithMc.modelContext?.registerTool) {
      return docWithMc.modelContext;
    }
  }
  if (typeof navigator !== "undefined") {
    const navWithMc = navigator as Navigator & {
      modelContext?: ModelContextContainer;
    };
    if (navWithMc.modelContext?.registerTool) {
      return navWithMc.modelContext;
    }
  }
  return null;
}

/**
 * Registers WebMCP tools for autonomous browser agents when supported by the browser.
 */
export function registerGameWebMcpTools(handlers: WebMcpHandlers): () => void {
  const modelContext = getModelContext();
  if (!modelContext) {
    return () => {
      // No-op when WebMCP is unavailable
    };
  }

  const toolNames = [
    "get_game_state",
    "roll_dice",
    "make_move",
    "new_game",
  ] as const;

  try {
    modelContext.registerTool<Record<string, never>>({
      name: "get_game_state",
      description:
        "Returns the current Royal Game of Ur state, including status, active player, dice roll, valid moves, and piece positions.",
      inputSchema: {
        type: "object",
        properties: {},
      },
      execute: () => {
        const s = handlers.getState();
        return JSON.stringify({
          status: s.status,
          currentPlayer: s.currentPlayer,
          gameMode: s.gameMode,
          aiDifficulty: s.aiDifficulty,
          diceRoll: s.diceRoll,
          winner: s.winner,
          message: s.message,
          validMoves: s.validMoves,
          pieces: s.pieces,
        });
      },
    });

    modelContext.registerTool<Record<string, never>>({
      name: "roll_dice",
      description:
        "Rolls the four-sided tetrahedral dice when status is 'rolling' for a human player.",
      inputSchema: {
        type: "object",
        properties: {},
      },
      execute: () => {
        const before = handlers.getState();
        if (before.status !== "rolling") {
          return JSON.stringify({
            ok: false,
            error: `Cannot roll while status is '${before.status}'.`,
          });
        }
        handlers.rollDice();
        return JSON.stringify({ ok: true, message: "Dice rolled." });
      },
    });

    modelContext.registerTool<{ pieceId: number }>({
      name: "make_move",
      description:
        "Executes a legal move for the specified pieceId when status is 'moving'.",
      inputSchema: {
        type: "object",
        properties: {
          pieceId: {
            type: "integer",
            description: "The ID of a piece present in validMoves.",
          },
        },
        required: ["pieceId"],
      },
      execute: ({ pieceId }) => {
        const s = handlers.getState();
        if (s.status !== "moving") {
          return JSON.stringify({
            ok: false,
            error: `Cannot move while status is '${s.status}'.`,
          });
        }
        const move = s.validMoves.find((m) => m.pieceId === pieceId);
        if (!move) {
          return JSON.stringify({
            ok: false,
            error: `No legal move for pieceId ${pieceId}.`,
            validMoves: s.validMoves,
          });
        }
        handlers.selectMove(move);
        return JSON.stringify({ ok: true, move });
      },
    });

    modelContext.registerTool<{
      gameMode?: GameState["gameMode"];
      aiDifficulty?: AIDifficulty;
    }>({
      name: "new_game",
      description:
        "Starts a fresh game of Royal Game of Ur with optional gameMode and aiDifficulty.",
      inputSchema: {
        type: "object",
        properties: {
          gameMode: {
            type: "string",
            enum: ["vsAI", "twoPlayer"],
            description: "Match mode.",
          },
          aiDifficulty: {
            type: "string",
            enum: ["casual", "smart", "master"],
            description: "AI skill level in vsAI mode.",
          },
        },
      },
      execute: (input) => {
        handlers.newGame(input);
        return JSON.stringify({ ok: true, ...input });
      },
    });
  } catch {
    // Ignore registration errors on partial or non-conforming implementations
  }

  return () => {
    if (!modelContext.unregisterTool) return;
    for (const name of toolNames) {
      try {
        modelContext.unregisterTool(name);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}
