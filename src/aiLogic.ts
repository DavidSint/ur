import {
  applyMove,
  calculateValidMoves,
  getCellProperties,
  getPlayerOutboundPath,
  getPlayerReturnPath,
} from "./gameLogic.ts";
import type {
  AIDifficulty,
  GameState,
  Move,
  Player,
  Position,
} from "./gameTypes.ts";

const ROLL_PROBABILITIES: ReadonlyArray<readonly [number, number]> = [
  [1, 0.2],
  [2, 0.4],
  [3, 0.2],
  [4, 0.2],
];

function getPieceProgress(
  position: Position,
  journey: "outbound" | "return" | null,
  player: Player,
): number {
  if (position === -1) return 0;
  const outboundPath = getPlayerOutboundPath(player);
  const returnPath = getPlayerReturnPath(player);
  if (position === 99) {
    return outboundPath.length + returnPath.length + 1;
  }
  if (journey === "return") {
    const idx = returnPath.indexOf(position);
    return idx >= 0 ? outboundPath.length + 1 + idx : outboundPath.length;
  }
  const idx = outboundPath.indexOf(position);
  return idx >= 0 ? idx + 1 : 0;
}

/**
 * Estimates the probability that an opponent piece could capture a piece
 * standing at `position` with `journey` on the next turn.
 */
function calculateCaptureRisk(
  position: Position,
  journey: "outbound" | "return",
  player: Player,
  gameState: GameState,
): number {
  if (position === -1 || position === 99) return 0;
  const cellProps = getCellProperties(position, journey);
  if (cellProps.isSafe || cellProps.isPrivate || cellProps.isStackable) {
    return 0;
  }

  const opponent: Player = player === "black" ? "white" : "black";
  const oppOutbound = getPlayerOutboundPath(opponent);
  const oppReturn = getPlayerReturnPath(opponent);
  let risk = 0;

  for (const [roll, prob] of ROLL_PROBABILITIES) {
    for (const oppPiece of gameState.pieces) {
      if (oppPiece.player !== opponent || oppPiece.position === 99) continue;

      const stack = gameState.stacks[oppPiece.position];
      if (stack && stack.pieces.length > 0) {
        const top = stack.pieces[stack.pieces.length - 1];
        if (top.id !== oppPiece.id) continue;
      }

      if (oppPiece.journey === "return") {
        const idx = oppReturn.indexOf(oppPiece.position);
        if (idx >= 0 && idx + roll < oppReturn.length) {
          if (oppReturn[idx + roll] === position && journey === "return") {
            risk += prob;
            break;
          }
        }
      } else {
        const idx =
          oppPiece.position === -1
            ? -1
            : oppOutbound.indexOf(oppPiece.position);
        const nextIdx = idx + roll;
        if (nextIdx <= oppOutbound.length - 1) {
          if (oppOutbound[nextIdx] === position && journey === "outbound") {
            risk += prob;
            break;
          }
        } else {
          const retIdx = nextIdx - oppOutbound.length;
          if (
            retIdx >= 0 &&
            retIdx < oppReturn.length &&
            oppReturn[retIdx] === position &&
            journey === "return"
          ) {
            risk += prob;
            break;
          }
        }
      }
    }
  }

  return Math.min(1, risk);
}

/**
 * Evaluates a board state from the perspective of `perspectivePlayer`.
 */
export function evaluateBoard(
  gameState: GameState,
  perspectivePlayer: Player,
): number {
  const opponent: Player = perspectivePlayer === "black" ? "white" : "black";
  let score = 0;

  for (const piece of gameState.pieces) {
    const sign = piece.player === perspectivePlayer ? 1 : -1;
    const progress = getPieceProgress(
      piece.position,
      piece.journey,
      piece.player,
    );

    if (piece.position === 99) {
      score += sign * 260;
      continue;
    }

    if (piece.position === -1) {
      score += sign * 5;
      continue;
    }

    score += sign * progress * 8;

    const journey = piece.journey ?? "outbound";
    const cellProps = getCellProperties(piece.position, journey);

    if (cellProps.isSafe) {
      score += sign * 18;
    }
    if (piece.position === 4 && journey === "return") {
      score += sign * 24;
    }
    if (cellProps.isRosette) {
      score += sign * 12;
    }

    const risk = calculateCaptureRisk(
      piece.position,
      journey,
      piece.player,
      gameState,
    );
    score -= sign * risk * (18 + progress * 1.8);
  }

  const privateStack = gameState.stacks[10];
  if (privateStack && privateStack.owner) {
    const ownerSign = privateStack.owner === perspectivePlayer ? 1 : -1;
    score += ownerSign * (22 + privateStack.pieces.length * 8);
  }

  for (const pos of ["b1", "w1", 6, 9] as Position[]) {
    const stack = gameState.stacks[pos];
    if (!stack || stack.pieces.length < 2) continue;
    const topPiece = stack.pieces[stack.pieces.length - 1];
    const trappedOpponentCount = stack.pieces.filter(
      (p) => p.player !== topPiece.player,
    ).length;
    if (trappedOpponentCount > 0) {
      const sign = topPiece.player === perspectivePlayer ? 1 : -1;
      score += sign * trappedOpponentCount * 28;
    }
  }

  const oppFinished = gameState.pieces.filter(
    (p) => p.player === opponent && p.position === 99,
  ).length;
  const selfFinished = gameState.pieces.filter(
    (p) => p.player === perspectivePlayer && p.position === 99,
  ).length;
  if (selfFinished === 7) score += 10000;
  if (oppFinished === 7) score -= 10000;

  return score;
}

/**
 * Evaluates a candidate move using tactical heuristics.
 */
function scoreMove(move: Move, gameState: GameState): number {
  let score = 0;
  const { pieces, stacks } = gameState;
  const movingPiece = pieces.find((p) => p.id === move.pieceId);

  if (!movingPiece) return -Infinity;

  if (move.isExit) {
    return 1200;
  }

  const player = movingPiece.player;
  const targetPosition = move.endPosition;
  const targetJourney: "outbound" | "return" = move.startsReturnJourney
    ? "return"
    : (movingPiece.journey ?? "outbound");
  const targetCellProps = getCellProperties(targetPosition, targetJourney);

  if (targetCellProps.isRosette) {
    score += 120;
  }

  if (move.takesPieceId !== undefined) {
    const takenPiece = pieces.find((p) => p.id === move.takesPieceId);
    const takenProgress = takenPiece
      ? getPieceProgress(
          takenPiece.position,
          takenPiece.journey,
          takenPiece.player,
        )
      : 6;
    score += 90 + takenProgress * 4;
  }

  if (targetPosition === 4 && targetJourney === "return") {
    score += 80;
  } else if (targetCellProps.isSafe) {
    score += 40;
  }

  if (targetPosition === 10) {
    const stack = stacks[10];
    if (!stack || stack.pieces.length === 0) {
      score += 65;
    } else if (stack.owner === player) {
      score += 48;
    }
  }

  if (targetCellProps.isStackable && targetPosition !== 10) {
    const stack = stacks[targetPosition];
    if (stack && stack.pieces.some((p) => p.player !== player)) {
      score += 55;
    }
  }

  const startProgress = getPieceProgress(
    move.startPosition,
    movingPiece.journey,
    player,
  );
  const endProgress = getPieceProgress(targetPosition, targetJourney, player);
  if (endProgress > startProgress) {
    score += (endProgress - startProgress) * 5 + endProgress * 1.5;
  }

  if (move.startPosition === -1) {
    score += 15;
  }

  if (move.startPosition !== -1) {
    const startJourney = movingPiece.journey ?? "outbound";
    const riskBefore = calculateCaptureRisk(
      move.startPosition,
      startJourney,
      player,
      gameState,
    );
    score += riskBefore * (25 + startProgress * 2);
  }

  const riskAfter = calculateCaptureRisk(
    targetPosition,
    targetJourney,
    player,
    gameState,
  );
  score -= riskAfter * (30 + endProgress * 2.5);

  return score;
}

/**
 * 1-ply expectimax evaluation over the opponent's 4 possible die rolls.
 */
function scoreMoveExpectimax(move: Move, gameState: GameState): number {
  const immediateBonus =
    (move.isExit ? 220 : 0) +
    (move.isRosette ? 75 : 0) +
    (move.takesPieceId !== undefined ? 45 : 0);

  const afterSelfState = applyMove(gameState, move);
  const aiPlayer = gameState.currentPlayer;
  const opponent: Player = aiPlayer === "black" ? "white" : "black";

  const selfExited = afterSelfState.pieces.filter(
    (p) => p.player === aiPlayer && p.position === 99,
  ).length;
  if (selfExited === 7) {
    return 100000;
  }

  if (move.isRosette) {
    return evaluateBoard(afterSelfState, aiPlayer) + immediateBonus + 55;
  }

  let expectedScore = 0;

  for (const [oppRoll, prob] of ROLL_PROBABILITIES) {
    const oppMoves = calculateValidMoves({
      ...afterSelfState,
      currentPlayer: opponent,
      diceRoll: oppRoll,
    });

    if (oppMoves.length === 0) {
      expectedScore += prob * evaluateBoard(afterSelfState, aiPlayer);
      continue;
    }

    let worstScoreForAI = Infinity;
    for (const oppMove of oppMoves) {
      const afterOppState = applyMove(
        { ...afterSelfState, currentPlayer: opponent, diceRoll: oppRoll },
        oppMove,
      );
      let evalScore = evaluateBoard(afterOppState, aiPlayer);
      if (oppMove.isRosette) {
        evalScore -= 45;
      }
      if (evalScore < worstScoreForAI) {
        worstScoreForAI = evalScore;
      }
    }

    expectedScore += prob * worstScoreForAI;
  }

  return expectedScore + immediateBonus;
}

/**
 * Chooses the best move for the AI based on difficulty level.
 */
export function chooseAIMove(
  validMoves: Move[],
  gameState: GameState,
  difficulty: AIDifficulty = "smart",
): Move | null {
  if (!validMoves || validMoves.length === 0) {
    return null;
  }

  if (validMoves.length === 1) {
    return validMoves[0];
  }

  if (difficulty === "casual") {
    const scored = validMoves
      .map((move) => ({
        move,
        score: scoreMove(move, gameState) + (Math.random() * 80 - 40),
      }))
      .sort((a, b) => b.score - a.score);
    const poolSize = Math.min(2, scored.length);
    const pick = Math.floor(Math.random() * poolSize);
    return scored[pick].move;
  }

  const scorer = difficulty === "master" ? scoreMoveExpectimax : scoreMove;

  const scoredMoves = validMoves.map((move) => ({
    move,
    score: scorer(move, gameState),
  }));

  const maxScore = Math.max(...scoredMoves.map((sm) => sm.score));
  const bestMoves = scoredMoves.filter((sm) => sm.score === maxScore);
  const randomIndex = Math.floor(Math.random() * bestMoves.length);
  return bestMoves[randomIndex].move;
}
