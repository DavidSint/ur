import React, { useMemo, useState } from "react";
import { getCellProperties, getMovePath } from "../gameLogic";
import {
  CellFxEvent,
  GameState,
  Move,
  OnlineRole,
  Piece,
  Position,
} from "../gameTypes";
import Cell, { PreviewOutcome } from "./Cell";
import Dice from "./Dice";
import PieceComponent from "./Piece";

const boardLayout: (Position | null)[][] = [
  ["w3", "w2", "w1", "w0", null, null, "w11", "w12"],
  [4, 5, 6, 7, 8, 9, 10, 13],
  ["b3", "b2", "b1", "b0", null, null, "b11", "b12"],
];

const pathHintDirections: Partial<
  Record<Position, "left" | "right" | "up" | "down">
> = {
  w0: "left",
  w1: "left",
  w2: "left",
  w3: "down",
  b0: "left",
  b1: "left",
  b2: "left",
  b3: "up",
  4: "right",
  5: "right",
  6: "right",
  7: "right",
  8: "right",
  9: "right",
  10: "right",
  w12: "left",
  w11: "left",
  b12: "left",
  b11: "left",
};

interface BoardProps {
  gameState: GameState;
  animatingStepIndex: number;
  keyboardSelectedMove: Move | null;
  onlineRole?: OnlineRole | null;
  cellFx?: CellFxEvent | null;
  onSelectMove: (move: Move) => void;
  handleRollDice: () => void;
}

const Board: React.FC<BoardProps> = ({
  gameState,
  animatingStepIndex,
  keyboardSelectedMove,
  onlineRole = null,
  cellFx = null,
  onSelectMove,
  handleRollDice,
}) => {
  const {
    pieces,
    stacks,
    status,
    validMoves,
    animatingPieceId,
    animationPath,
    lastMove,
    lastRoll,
    currentPlayer,
    gameMode,
    showPathHints,
  } = gameState;

  const [hoveredMove, setHoveredMove] = useState<Move | null>(null);

  const activePreviewMove =
    status === "moving" ? (hoveredMove ?? keyboardSelectedMove) : null;

  const previewPath = useMemo(() => {
    if (!activePreviewMove || !gameState.diceRoll) return [];
    const piece = pieces.find((p) => p.id === activePreviewMove.pieceId);
    return getMovePath(
      activePreviewMove.startPosition,
      gameState.diceRoll,
      currentPlayer,
      piece?.journey ?? null,
    );
  }, [activePreviewMove, gameState.diceRoll, pieces, currentPlayer]);

  const previewOutcome: PreviewOutcome = useMemo(() => {
    if (!activePreviewMove || activePreviewMove.isExit) return null;
    if (activePreviewMove.takesPieceId !== undefined) return "capture";
    if (activePreviewMove.isRosette) return "rosette";
    if (getCellProperties(activePreviewMove.endPosition).isStackable) {
      return "stack";
    }
    return "normal";
  }, [activePreviewMove]);

  const piecesByPosition = useMemo(() => {
    const map = new Map<Position | null, Piece[]>();
    boardLayout.flat().forEach((pos) => {
      if (pos !== null) map.set(pos, []);
    });
    map.set(-1, []);
    map.set(99, []);

    pieces.forEach((piece) => {
      const currentList = map.get(piece.position) ?? [];
      map.set(piece.position, [...currentList, piece]);
    });

    Object.entries(stacks).forEach(([pos, stackInfo]) => {
      if (stackInfo && stackInfo.pieces.length > 0) {
        if (pos.startsWith("b") || pos.startsWith("w")) {
          map.set(pos as Position, stackInfo.pieces);
        } else {
          map.set(parseInt(pos, 10) as Position, stackInfo.pieces);
        }
      }
    });

    return map;
  }, [pieces, stacks]);

  const currentAnimPos: Position | null =
    status === "animating" &&
    animatingPieceId !== null &&
    animationPath.length > 0
      ? animationPath[Math.min(animatingStepIndex, animationPath.length - 1)]
      : null;

  const getPiecesOnCell = (position: Position | null): Piece[] => {
    if (position === null) return [];

    const basePieces = piecesByPosition.get(position) ?? [];

    if (status === "animating" && animatingPieceId !== null) {
      const withoutAnimating = basePieces.filter(
        (p) => p.id !== animatingPieceId,
      );
      if (currentAnimPos === position) {
        const animatingPiece = pieces.find((p) => p.id === animatingPieceId);
        if (animatingPiece) {
          return [...withoutAnimating, animatingPiece];
        }
      }
      return withoutAnimating;
    }

    return basePieces;
  };

  const possibleStartPositions =
    status === "moving" ? validMoves.map((m) => m.startPosition) : [];
  const possibleEndPositions =
    status === "moving" ? validMoves.map((m) => m.endPosition) : [];

  const blackOffBoard =
    piecesByPosition
      .get(-1)
      ?.filter(
        (p) =>
          p.player === "black" &&
          !(status === "animating" && p.id === animatingPieceId),
      ) ?? [];
  const whiteOffBoard =
    piecesByPosition
      .get(-1)
      ?.filter(
        (p) =>
          p.player === "white" &&
          !(status === "animating" && p.id === animatingPieceId),
      ) ?? [];

  const blackFinished =
    piecesByPosition
      .get(99)
      ?.filter(
        (p) =>
          p.player === "black" &&
          !(
            status === "animating" &&
            p.id === animatingPieceId &&
            currentAnimPos !== 99
          ),
      ) ?? [];
  const whiteFinished =
    piecesByPosition
      .get(99)
      ?.filter(
        (p) =>
          p.player === "white" &&
          !(
            status === "animating" &&
            p.id === animatingPieceId &&
            currentAnimPos !== 99
          ),
      ) ?? [];

  const canPlayerInteract = status === "rolling" || status === "moving";
  const isLocalPlayersTurn =
    gameMode === "twoPlayer"
      ? true
      : gameMode === "online"
        ? onlineRole === currentPlayer
        : currentPlayer === "black";

  const canRoll = status === "rolling" && isLocalPlayersTurn;
  const canSelectMove = status === "moving" && isLocalPlayersTurn;

  const whiteExitMove =
    canSelectMove && currentPlayer === "white"
      ? activePreviewMove?.isExit
        ? activePreviewMove
        : validMoves.find((m) => m.isExit)
      : undefined;

  const blackExitMove =
    canSelectMove && currentPlayer === "black"
      ? activePreviewMove?.isExit
        ? activePreviewMove
        : validMoves.find((m) => m.isExit)
      : undefined;

  const blackDisplayRoll =
    currentPlayer === "black" && gameState.diceRoll !== null
      ? gameState.diceRoll
      : lastRoll?.player === "black"
        ? lastRoll.value
        : null;

  const whiteDisplayRoll =
    currentPlayer === "white" && gameState.diceRoll !== null
      ? gameState.diceRoll
      : lastRoll?.player === "white"
        ? lastRoll.value
        : null;

  return (
    <div className="board-shell">
      <section
        className={`player-strip white-strip ${currentPlayer === "white" && !gameState.winner ? "is-active-turn" : ""}`}
        aria-label="White player area"
      >
        <div className="tray-block start-tray">
          <div className="tray-header">
            <span className="tray-title">
              {gameMode === "vsAI" ? "AI Reserve" : "White Reserve"}
            </span>
            <span className="tray-count">{whiteOffBoard.length}</span>
          </div>
          <div className="piece-container">
            {whiteOffBoard.map((piece) => {
              const moveForThisPiece =
                canSelectMove && currentPlayer === "white"
                  ? validMoves.find(
                      (m) => m.pieceId === piece.id && m.startPosition === -1,
                    )
                  : undefined;
              const canThisPieceMove = moveForThisPiece !== undefined;

              return (
                <PieceComponent
                  key={piece.id}
                  piece={piece}
                  isTop={true}
                  isPossibleStart={canThisPieceMove}
                  isPreviewed={activePreviewMove?.pieceId === piece.id}
                  onSelectMove={
                    canThisPieceMove
                      ? () => onSelectMove(moveForThisPiece!)
                      : undefined
                  }
                  onHoverStart={
                    canThisPieceMove
                      ? () => setHoveredMove(moveForThisPiece!)
                      : undefined
                  }
                  onHoverEnd={
                    canThisPieceMove ? () => setHoveredMove(null) : undefined
                  }
                  tabIndex={canThisPieceMove ? 0 : -1}
                />
              );
            })}
          </div>
        </div>

        <Dice
          diceRoll={whiteDisplayRoll}
          rollId={lastRoll?.player === "white" ? lastRoll.id : 0}
          onRollDice={handleRollDice}
          disabled={
            currentPlayer !== "white" ||
            !canRoll ||
            !!gameState.winner ||
            !canPlayerInteract
          }
          mode={
            gameMode === "twoPlayer" ||
            (gameMode === "online" && onlineRole === "white")
              ? "interactive"
              : "display"
          }
          label={gameMode === "vsAI" ? "AI Roll" : "White Roll"}
        />

        <div
          className={`tray-block finish-tray ${whiteExitMove ? "exit-ready" : ""}`}
          onClick={
            whiteExitMove ? () => onSelectMove(whiteExitMove) : undefined
          }
          onKeyDown={
            whiteExitMove
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectMove(whiteExitMove);
                  }
                }
              : undefined
          }
          role={whiteExitMove ? "button" : undefined}
          tabIndex={whiteExitMove ? 0 : undefined}
          aria-label={
            whiteExitMove ? "Bear off White piece to finish" : undefined
          }
          title="White finished pieces"
        >
          <div className="tray-header">
            <span className="tray-title">Exited</span>
            <span className="tray-count">{whiteFinished.length}/7</span>
          </div>
          <div className="finish-pips">
            {Array.from({ length: 7 }).map((_, idx) => (
              <span
                key={idx}
                className={`finish-pip white ${idx < whiteFinished.length ? "filled" : ""}`}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="board-frame">
        <div
          className="board-grid"
          role="region"
          aria-label="Royal Game of Ur board"
        >
          {boardLayout.map((row, rowIndex) =>
            row.map((position, colIndex) => {
              const cellKey = `${rowIndex}-${colIndex}`;
              const piecesOnCell = getPiecesOnCell(position);
              const isPossibleStart =
                position !== null &&
                canSelectMove &&
                possibleStartPositions.includes(position);
              const isPossibleEnd =
                position !== null &&
                canSelectMove &&
                possibleEndPositions.includes(position);

              const isPathStep =
                position !== null &&
                canSelectMove &&
                previewPath.includes(position);
              const isPreviewEnd =
                position !== null &&
                canSelectMove &&
                activePreviewMove !== null &&
                !activePreviewMove.isExit &&
                activePreviewMove.endPosition === position;

              const movesEndingHere =
                position !== null && canSelectMove
                  ? validMoves.filter((m) => m.endPosition === position)
                  : [];

              const destinationMove =
                isPreviewEnd && activePreviewMove
                  ? activePreviewMove
                  : movesEndingHere.length === 1
                    ? movesEndingHere[0]
                    : undefined;

              const isLastMoveStart =
                position !== null && lastMove?.startPosition === position;
              const isLastMoveEnd =
                position !== null && lastMove?.endPosition === position;

              return (
                <Cell
                  key={cellKey}
                  position={position}
                  rowIndex={rowIndex}
                  colIndex={colIndex}
                  pieces={piecesOnCell}
                  stackOwner={
                    position === 10 ? (stacks[10]?.owner ?? null) : null
                  }
                  isPossibleStart={isPossibleStart}
                  isPossibleEnd={isPossibleEnd}
                  isPathStep={isPathStep}
                  isPreviewEnd={isPreviewEnd}
                  previewOutcome={isPreviewEnd ? previewOutcome : null}
                  isLastMoveStart={isLastMoveStart}
                  isLastMoveEnd={isLastMoveEnd}
                  cellFxType={
                    position !== null && cellFx?.position === position
                      ? cellFx.type
                      : null
                  }
                  showPathHint={showPathHints}
                  pathHintDirection={
                    position !== null
                      ? (pathHintDirections[position] ?? null)
                      : null
                  }
                  animatingPieceId={animatingPieceId}
                  previewedPieceId={activePreviewMove?.pieceId ?? null}
                  validMoves={validMoves}
                  destinationMove={destinationMove}
                  onSelectMove={(move) => {
                    setHoveredMove(null);
                    onSelectMove(move);
                  }}
                  onHoverMove={setHoveredMove}
                />
              );
            }),
          )}
        </div>
      </div>

      <section
        className={`player-strip black-strip ${currentPlayer === "black" && !gameState.winner ? "is-active-turn" : ""}`}
        aria-label="Black player area"
      >
        <div className="tray-block start-tray">
          <div className="tray-header">
            <span className="tray-title">
              {gameMode === "vsAI" ? "Your Reserve" : "Black Reserve"}
            </span>
            <span className="tray-count">{blackOffBoard.length}</span>
          </div>
          <div className="piece-container">
            {blackOffBoard.map((piece) => {
              const moveForThisPiece =
                canSelectMove && currentPlayer === "black"
                  ? validMoves.find(
                      (m) => m.pieceId === piece.id && m.startPosition === -1,
                    )
                  : undefined;
              const canThisPieceMove = moveForThisPiece !== undefined;

              return (
                <PieceComponent
                  key={piece.id}
                  piece={piece}
                  isTop={true}
                  isPossibleStart={canThisPieceMove}
                  isPreviewed={activePreviewMove?.pieceId === piece.id}
                  onSelectMove={
                    canThisPieceMove
                      ? () => {
                          setHoveredMove(null);
                          onSelectMove(moveForThisPiece!);
                        }
                      : undefined
                  }
                  onHoverStart={
                    canThisPieceMove
                      ? () => setHoveredMove(moveForThisPiece!)
                      : undefined
                  }
                  onHoverEnd={
                    canThisPieceMove ? () => setHoveredMove(null) : undefined
                  }
                  tabIndex={canThisPieceMove ? 0 : -1}
                />
              );
            })}
          </div>
        </div>

        <Dice
          diceRoll={blackDisplayRoll}
          rollId={lastRoll?.player === "black" ? lastRoll.id : 0}
          onRollDice={handleRollDice}
          disabled={
            currentPlayer !== "black" ||
            !canRoll ||
            !!gameState.winner ||
            !canPlayerInteract
          }
          mode={
            gameMode === "online" && onlineRole !== "black"
              ? "display"
              : "interactive"
          }
          label="Black Roll"
        />

        <div
          className={`tray-block finish-tray ${blackExitMove ? "exit-ready" : ""}`}
          onClick={
            blackExitMove
              ? () => {
                  setHoveredMove(null);
                  onSelectMove(blackExitMove);
                }
              : undefined
          }
          onKeyDown={
            blackExitMove
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setHoveredMove(null);
                    onSelectMove(blackExitMove);
                  }
                }
              : undefined
          }
          role={blackExitMove ? "button" : undefined}
          tabIndex={blackExitMove ? 0 : undefined}
          aria-label={
            blackExitMove ? "Bear off Black piece to finish" : undefined
          }
          title="Black finished pieces"
        >
          <div className="tray-header">
            <span className="tray-title">Exited</span>
            <span className="tray-count">{blackFinished.length}/7</span>
          </div>
          <div className="finish-pips">
            {Array.from({ length: 7 }).map((_, idx) => (
              <span
                key={idx}
                className={`finish-pip black ${idx < blackFinished.length ? "filled" : ""}`}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="mobile-dice-dock">
        {gameMode === "vsAI" && currentPlayer === "white" ? (
          <Dice
            diceRoll={whiteDisplayRoll}
            rollId={lastRoll?.player === "white" ? lastRoll.id : 0}
            onRollDice={handleRollDice}
            disabled={true}
            mode="display"
            label="AI Roll"
          />
        ) : gameMode === "online" && onlineRole !== currentPlayer ? (
          <Dice
            diceRoll={
              currentPlayer === "white" ? whiteDisplayRoll : blackDisplayRoll
            }
            rollId={lastRoll?.player === currentPlayer ? lastRoll.id : 0}
            onRollDice={handleRollDice}
            disabled={true}
            mode="display"
            label={currentPlayer === "white" ? "White's Turn" : "Black's Turn"}
          />
        ) : (
          <Dice
            diceRoll={
              currentPlayer === "white" ? whiteDisplayRoll : blackDisplayRoll
            }
            rollId={lastRoll?.player === currentPlayer ? lastRoll.id : 0}
            onRollDice={handleRollDice}
            disabled={!canRoll || !!gameState.winner || !canPlayerInteract}
            mode="interactive"
          />
        )}
      </div>
    </div>
  );
};

export default Board;
