import React, { useEffect, useRef, useState } from "react";
import { OnlineRole } from "../gameTypes";
import {
  generateRoomCode,
  parseRoomInput,
  RoomConnectionStatus,
} from "../onlineClient";

interface OnlineModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string | null;
  connectionStatus: RoomConnectionStatus;
  onlineRole: OnlineRole | null;
  playersConnected: number;
  onJoinRoom: (roomId: string, isCreator: boolean) => void;
  onLeaveRoom: () => void;
}

const OnlineModal: React.FC<OnlineModalProps> = ({
  isOpen,
  onClose,
  roomId,
  connectionStatus,
  onlineRole,
  playersConnected,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [joinInput, setJoinInput] = useState("");
  const [copied, setCopied] = useState(false);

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

  const inviteUrl =
    roomId && typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}?room=${roomId}`
      : "";

  const handleCopyInvite = () => {
    if (!inviteUrl) return;
    void navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateRoom = () => {
    onJoinRoom(generateRoomCode(), true);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseRoomInput(joinInput);
    if (parsed) {
      onJoinRoom(parsed, false);
      setJoinInput("");
    }
  };

  return (
    <dialog ref={dialogRef} className="modal online-modal">
      <div className="modal-header">
        <h2>Online Room (P2P WebRTC)</h2>
        <button
          type="button"
          className="modal-close-x"
          onClick={onClose}
          aria-label="Close online room dialog"
        >
          ✕
        </button>
      </div>

      {roomId ? (
        <div className="online-active-box">
          <div className="online-status-row">
            <span className={`online-dot status-${connectionStatus}`} />
            <span>
              {connectionStatus === "connected"
                ? playersConnected < 2
                  ? `Connected (${onlineRole ?? "player"}) — Waiting for opponent`
                  : `Connected as ${onlineRole ?? "player"} (${playersConnected}/2 players)`
                : connectionStatus === "connecting"
                  ? "Connecting to room..."
                  : connectionStatus === "error"
                    ? "Connection error — check network"
                    : "Disconnected"}
            </span>
          </div>

          <div className="online-code-row">
            <span>Room Code:</span>
            <strong className="online-room-code">{roomId}</strong>
          </div>

          <div className="online-invite-row">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              aria-label="Invite link"
              className="online-input"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="primary-btn"
              onClick={handleCopyInvite}
            >
              {copied ? "Copied!" : "Copy Link"}
            </button>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={onLeaveRoom}
            >
              Leave Room
            </button>
            <button type="button" className="primary-btn" onClick={onClose}>
              Back to Board
            </button>
          </div>
        </div>
      ) : (
        <div className="online-setup-box">
          <p className="online-desc">
            Create a private room and share the link with a friend, or join an
            existing room code.
          </p>

          <button
            type="button"
            className="primary-btn online-create-btn"
            onClick={handleCreateRoom}
          >
            Create New Room
          </button>

          <form onSubmit={handleJoinSubmit} className="online-join-form">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter room code or invite link"
              aria-label="Room code or invite link"
              className="online-input"
            />
            <button type="submit" className="secondary-btn">
              Join
            </button>
          </form>

          <p className="online-host-note">
            Direct peer-to-peer WebRTC — no account or server required.
          </p>
        </div>
      )}
    </dialog>
  );
};

export default OnlineModal;
