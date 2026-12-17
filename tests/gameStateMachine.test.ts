import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chooseAIMove } from "../src/aiLogic.ts";
import {
  applyMove,
  calculateValidMoves,
  determineNextStateAfterMove,
  getMovePath,
  initializeGameState,
} from "../src/gameLogic.ts";
import { extractRemoteSnapshot, gameReducer } from "../src/gameReducer.ts";
import type { GameState } from "../src/gameTypes.ts";

function createSeededRoller(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    const r = state / 0x100000000;
    if (r < 0.2) return 1;
    if (r < 0.6) return 2;
    if (r < 0.8) return 3;
    return 4;
  };
}

describe("Royal Game of Ur state machine & rules", () => {
  it("completes 20 full AI-vs-AI games without deadlocks or piece invariant violations", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const nextRoll = createSeededRoller(seed * 997);
      let state = initializeGameState("black");
      let steps = 0;

      while (!state.winner && steps < 2500) {
        steps += 1;
        const roll = nextRoll();
        const stateWithRoll: GameState = { ...state, diceRoll: roll };
        const validMoves = calculateValidMoves(stateWithRoll);

        if (validMoves.length === 0) {
          const nextPlayer =
            state.currentPlayer === "black" ? "white" : "black";
          state = {
            ...state,
            diceRoll: null,
            validMoves: [],
            currentPlayer: nextPlayer,
            status: nextPlayer === "white" ? "ai_thinking" : "rolling",
          };
          continue;
        }

        const chosen = chooseAIMove(validMoves, stateWithRoll, "smart");
        if (!chosen) {
          assert.fail(`Expected a move for seed ${seed} at step ${steps}`);
        }

        const afterMove = applyMove(stateWithRoll, chosen);
        assert.equal(afterMove.status, "animating");
        assert.ok(afterMove.animationPath.length >= 1);

        const nextInfo = determineNextStateAfterMove(afterMove, chosen);
        state = {
          ...afterMove,
          ...nextInfo,
          animatingPieceId: null,
          animationStartPos: null,
          animationEndPos: null,
          animationPath: [],
          pendingMove: null,
        };

        assert.equal(state.pieces.length, 14);
        for (const stack of Object.values(state.stacks)) {
          if (stack) {
            assert.ok(stack.pieces.length <= 4, "Stack exceeded max size 4");
          }
        }
      }

      assert.ok(
        state.winner === "black" || state.winner === "white",
        `Game ${seed} did not finish within 2500 steps`,
      );
    }
  });

  it("grants extra roll on rosette without switching player", () => {
    const state = initializeGameState("black");
    const withRoll: GameState = { ...state, diceRoll: 4 };
    const moves = calculateValidMoves(withRoll);
    const rosetteMove = moves.find((m) => m.endPosition === "b3");
    if (!rosetteMove) {
      assert.fail("Roll of 4 from start should reach b3 rosette");
    }
    assert.equal(rosetteMove.isRosette, true);

    const after = applyMove(withRoll, rosetteMove);
    const next = determineNextStateAfterMove(after, rosetteMove);
    assert.equal(next.currentPlayer, "black");
    assert.equal(next.status, "rolling");
  });

  it("transitions AI to ai_thinking on rosette extra roll", () => {
    const state = initializeGameState("white");
    const withRoll: GameState = {
      ...state,
      currentPlayer: "white",
      diceRoll: 4,
    };
    const moves = calculateValidMoves(withRoll);
    const rosetteMove = moves.find((m) => m.endPosition === "w3");
    if (!rosetteMove) {
      assert.fail("Expected rosette move w3");
    }

    const after = applyMove(withRoll, rosetteMove);
    const next = determineNextStateAfterMove(after, rosetteMove);
    assert.equal(next.currentPlayer, "white");
    assert.equal(next.status, "ai_thinking");
  });

  it("enforces private stackable cell 10 ownership and releases when emptied", () => {
    let state = initializeGameState("black");
    const b0 = state.pieces.find((p) => p.player === "black" && p.id === 0)!;
    const w0 = state.pieces.find((p) => p.player === "white" && p.id === 7)!;
    b0.position = 8;
    b0.journey = "outbound";
    w0.position = 8;
    w0.journey = "return";

    const blackRoll2 = calculateValidMoves({ ...state, diceRoll: 2 });
    const claim10 = blackRoll2.find(
      (m) => m.pieceId === 0 && m.endPosition === 10,
    );
    if (!claim10) {
      assert.fail("Black should be able to claim empty cell 10");
    }

    state = applyMove({ ...state, diceRoll: 2 }, claim10);
    assert.equal(state.stacks[10]?.owner, "black");

    const whiteMoves = calculateValidMoves({
      ...state,
      currentPlayer: "white",
      diceRoll: 2,
    });
    const whiteTo10 = whiteMoves.find(
      (m) => m.pieceId === 7 && m.endPosition === 10,
    );
    assert.equal(
      whiteTo10,
      undefined,
      "White cannot enter cell 10 while owned by Black",
    );

    const blackLeave = calculateValidMoves({
      ...state,
      currentPlayer: "black",
      diceRoll: 1,
    }).find((m) => m.pieceId === 0 && m.startPosition === 10);
    if (!blackLeave) {
      assert.fail("Expected black piece to be able to leave cell 10");
    }
    state = applyMove(
      { ...state, currentPlayer: "black", diceRoll: 1 },
      blackLeave,
    );
    assert.equal(state.stacks[10]?.owner, null);
  });

  it("protects return-journey pieces on square 4 and requires exact roll to exit", () => {
    const state = initializeGameState("black");
    const b0 = state.pieces.find((p) => p.player === "black" && p.id === 0)!;
    const w0 = state.pieces.find((p) => p.player === "white" && p.id === 7)!;
    b0.position = 4;
    b0.journey = "return";
    w0.position = 6;
    w0.journey = "return";

    const whiteMoves = calculateValidMoves({
      ...state,
      currentPlayer: "white",
      diceRoll: 2,
    });
    const takeOn4 = whiteMoves.find(
      (m) => m.pieceId === 7 && m.endPosition === 4,
    );
    assert.equal(takeOn4, undefined, "Square 4 is safe for return pieces");

    const blackRoll2 = calculateValidMoves({ ...state, diceRoll: 2 });
    assert.equal(
      blackRoll2.find((m) => m.pieceId === 0),
      undefined,
      "Roll of 2 from square 4 overshoots exit",
    );

    const blackRoll1 = calculateValidMoves({ ...state, diceRoll: 1 });
    const exitMove = blackRoll1.find((m) => m.pieceId === 0 && m.isExit);
    assert.ok(exitMove, "Roll of 1 from square 4 exits the board");
    assert.deepEqual(getMovePath(4, 1, "black", "return"), [99]);
  });

  it("supports casual, smart, and master AI difficulties", () => {
    const state = initializeGameState("white");
    const withRoll: GameState = {
      ...state,
      currentPlayer: "white",
      diceRoll: 2,
    };
    const moves = calculateValidMoves(withRoll);

    for (const diff of ["casual", "smart", "master"] as const) {
      const move = chooseAIMove(moves, withRoll, diff);
      assert.ok(move, `Expected valid move for ${diff} AI`);
    }
  });

  it("supports reducer flow and undoing a human move with exact roll preserved", () => {
    let state = initializeGameState("black");
    state = gameReducer(state, { type: "ROLL_HUMAN", roll: 2, rollId: 1 });
    assert.equal(state.status, "moving");
    assert.equal(state.diceRoll, 2);
    assert.ok(state.validMoves.length > 0);

    const firstMove = state.validMoves[0];
    state = gameReducer(state, { type: "SELECT_MOVE", move: firstMove });
    assert.equal(state.status, "animating");
    assert.equal(state.history.length, 1);

    state = gameReducer(state, { type: "FINISH_ANIMATION" });
    assert.equal(state.status, "ai_thinking");

    // Simulate a second human turn where the player undoes their move
    let twoPlayer = initializeGameState("black");
    twoPlayer = gameReducer(twoPlayer, {
      type: "NEW_GAME",
      gameMode: "twoPlayer",
    });
    twoPlayer = gameReducer(twoPlayer, {
      type: "ROLL_HUMAN",
      roll: 3,
      rollId: 2,
    });
    const move3 = twoPlayer.validMoves[0];
    twoPlayer = gameReducer(twoPlayer, { type: "SELECT_MOVE", move: move3 });
    twoPlayer = gameReducer(twoPlayer, { type: "FINISH_ANIMATION" });
    assert.equal(twoPlayer.currentPlayer, "white");

    const undone = gameReducer(twoPlayer, { type: "UNDO_MOVE" });
    assert.equal(undone.currentPlayer, "black");
    assert.equal(undone.status, "moving");
    assert.equal(undone.diceRoll, 3);
    assert.equal(undone.history.length, 0);
    assert.equal(
      undone.pieces.find((p) => p.id === move3.pieceId)?.position,
      -1,
    );
  });

  it("synchronizes remote state snapshots via SYNC_REMOTE_STATE", () => {
    let host = initializeGameState("black");
    host = gameReducer(host, { type: "NEW_GAME", gameMode: "online" });
    host = gameReducer(host, { type: "ROLL_HUMAN", roll: 4, rollId: 1 });
    const snapshot = extractRemoteSnapshot(host);

    let guest = initializeGameState("black");
    guest = gameReducer(guest, { type: "NEW_GAME", gameMode: "online" });
    guest = gameReducer(guest, { type: "SYNC_REMOTE_STATE", snapshot });

    assert.equal(guest.status, "moving");
    assert.equal(guest.diceRoll, 4);
    assert.equal(guest.validMoves.length, host.validMoves.length);
  });
});
