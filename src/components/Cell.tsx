import React, { memo } from "react";
import { getCellProperties } from "../gameLogic";
import { Move, Piece, Player, Position } from "../gameTypes";
import PieceComponent from "./Piece";
import BasicCellSVG from "./svgs/BasicCellSVG";
import PrivateStackableCellSVG from "./svgs/PrivateStackableCellSVG";
import ReturnSafeCellSVG from "./svgs/ReturnSafeCellSVG";
import RosetteCellSVG from "./svgs/RosetteCellSVG";
import StackableCellSVG from "./svgs/StackableCellSVG";

export type PreviewOutcome = "capture" | "rosette" | "stack" | "normal" | null;

interface CellProps {
  position: Position | null;
  rowIndex: number;
  colIndex: number;
  pieces: Piece[];
  stackOwner?: Player | null;
  isPossibleStart?: boolean;
  isPossibleEnd?: boolean;
  isPathStep?: boolean;
  isPreviewEnd?: boolean;
  previewOutcome?: PreviewOutcome;
  isLastMoveStart?: boolean;
  isLastMoveEnd?: boolean;
  cellFxType?: "capture" | "rosette" | null;
  showPathHint?: boolean;
  pathHintDirection?: "left" | "right" | "up" | "down" | null;
  animatingPieceId: number | null;
  previewedPieceId: number | null;
  validMoves: Move[];
  destinationMove?: Move;
  onSelectMove?: (move: Move) => void;
  onHoverMove?: (move: Move | null) => void;
}

const Cell: React.FC<CellProps> = ({
  position,
  rowIndex,
  colIndex,
  pieces,
  stackOwner = null,
  isPossibleStart = false,
  isPossibleEnd = false,
  isPathStep = false,
  isPreviewEnd = false,
  previewOutcome = null,
  isLastMoveStart = false,
  isLastMoveEnd = false,
  cellFxType = null,
  showPathHint = false,
  pathHintDirection = null,
  animatingPieceId,
  previewedPieceId,
  validMoves,
  destinationMove,
  onSelectMove,
  onHoverMove,
}) => {
  const gridStyle = {
    "--grid-row": rowIndex + 1,
    "--grid-col": colIndex + 1,
  } as React.CSSProperties;

  if (position === null) {
    return <div className="cell empty" style={gridStyle} aria-hidden="true" />;
  }

  const properties = getCellProperties(position);

  const topPiece = pieces.length > 0 ? pieces[pieces.length - 1] : null;
  const moveForTopPiece =
    isPossibleStart && topPiece
      ? validMoves.find(
          (move) =>
            move.pieceId === topPiece.id &&
            move.startPosition === topPiece.position,
        )
      : undefined;

  const clickableMove = destinationMove ?? moveForTopPiece;
  const isCellClickable = Boolean(clickableMove && onSelectMove);

  const cellClasses = [
    "cell",
    isPossibleStart ? "possible-start-cell" : "",
    isPossibleEnd ? "possible-end" : "",
    isPathStep ? "path-step" : "",
    isPreviewEnd ? "preview-end" : "",
    previewOutcome ? `outcome-${previewOutcome}` : "",
    isLastMoveStart ? "last-move-start" : "",
    isLastMoveEnd ? "last-move-end" : "",
    cellFxType ? `cell-fx-${cellFxType}` : "",
    isCellClickable ? "clickable-cell" : "",
  ]
    .filter(Boolean)
    .join(" ");

  let CellBackgroundSVG: React.FC = BasicCellSVG;
  if (properties.isRosette) {
    CellBackgroundSVG = RosetteCellSVG;
  } else if (position === 10) {
    CellBackgroundSVG = () => <PrivateStackableCellSVG owner={stackOwner} />;
  } else if (properties.isStackable) {
    CellBackgroundSVG = StackableCellSVG;
  } else if (position === 4) {
    CellBackgroundSVG = ReturnSafeCellSVG;
  }

  const handleCellClick = () => {
    if (clickableMove && onSelectMove) {
      onSelectMove(clickableMove);
    }
  };

  const handleCellKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      clickableMove &&
      onSelectMove &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      onSelectMove(clickableMove);
    }
  };

  const handleMouseEnter = () => {
    if (moveForTopPiece && onHoverMove) {
      onHoverMove(moveForTopPiece);
    }
  };

  const handleMouseLeave = () => {
    if (moveForTopPiece && onHoverMove) {
      onHoverMove(null);
    }
  };

  return (
    <div
      className={cellClasses}
      style={gridStyle}
      title={`Square ${position}`}
      onClick={isCellClickable ? handleCellClick : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onKeyDown={isCellClickable ? handleCellKeyDown : undefined}
      role={isCellClickable ? "button" : undefined}
      tabIndex={isCellClickable ? 0 : undefined}
      aria-label={
        destinationMove
          ? `Move piece to square ${position}`
          : moveForTopPiece
            ? `Select piece on square ${position}`
            : undefined
      }
    >
      <CellBackgroundSVG />

      {showPathHint && pathHintDirection && (
        <span
          className={`path-hint-arrow dir-${pathHintDirection}`}
          aria-hidden="true"
        >
          {pathHintDirection === "left"
            ? "‹"
            : pathHintDirection === "right"
              ? "›"
              : pathHintDirection === "up"
                ? "˄"
                : "˅"}
        </span>
      )}

      {isPathStep && !isPreviewEnd && (
        <span className="path-step-dot" aria-hidden="true" />
      )}

      {isPreviewEnd && previewOutcome && (
        <span
          className={`preview-badge badge-${previewOutcome}`}
          aria-hidden="true"
        >
          {previewOutcome === "capture"
            ? "✕"
            : previewOutcome === "rosette"
              ? "✦"
              : previewOutcome === "stack"
                ? "+"
                : "◎"}
        </span>
      )}

      {cellFxType && (
        <span className={`cell-fx-ring fx-${cellFxType}`} aria-hidden="true" />
      )}

      {pieces.map((piece, index) => {
        const isTopPiece = index === pieces.length - 1;
        const canThisPieceBeClicked = isPossibleStart && isTopPiece;
        const moveForThisPiece = canThisPieceBeClicked
          ? validMoves.find(
              (move) =>
                move.pieceId === piece.id &&
                move.startPosition === piece.position,
            )
          : undefined;

        const isHopping = piece.id === animatingPieceId;

        return (
          <PieceComponent
            key={piece.id}
            piece={piece}
            isTop={isTopPiece}
            isPossibleStart={canThisPieceBeClicked}
            isPreviewed={piece.id === previewedPieceId}
            isMoving={isHopping}
            isHopping={isHopping}
            style={
              {
                "--stack-index": index,
              } as React.CSSProperties
            }
            onSelectMove={
              canThisPieceBeClicked && moveForThisPiece && onSelectMove
                ? () => onSelectMove(moveForThisPiece)
                : undefined
            }
            onHoverStart={
              moveForThisPiece && onHoverMove
                ? () => onHoverMove(moveForThisPiece)
                : undefined
            }
            onHoverEnd={
              moveForThisPiece && onHoverMove
                ? () => onHoverMove(null)
                : undefined
            }
            interactive={false}
          />
        );
      })}
    </div>
  );
};

export default memo(Cell);
