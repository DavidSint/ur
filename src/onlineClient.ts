import type { OnlineRole, RemoteGameSnapshot } from "./gameTypes";

export type RoomConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export type ServerRoomMessage =
  | {
      type: "room_info";
      roomId: string;
      role: OnlineRole;
      playersConnected: number;
      snapshot: RemoteGameSnapshot | null;
    }
  | {
      type: "state_sync";
      snapshot: RemoteGameSnapshot;
    }
  | {
      type: "rematch";
      snapshot: RemoteGameSnapshot;
    };

export interface UrRoomCallbacks {
  onStatusChange: (status: RoomConnectionStatus) => void;
  onRoomInfo: (info: {
    roomId: string;
    role: OnlineRole;
    playersConnected: number;
    snapshot: RemoteGameSnapshot | null;
  }) => void;
  onRemoteState: (snapshot: RemoteGameSnapshot, isRematch: boolean) => void;
}

const DEFAULT_PARTYKIT_HOST = "royal-game-of-ur.partykit.dev";

export function getPartyKitHost(): string {
  const configured = import.meta.env.VITE_PARTYKIT_HOST?.trim();
  return configured && configured.length > 0
    ? configured
    : DEFAULT_PARTYKIT_HOST;
}

export function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function parseRoomInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("://")) {
      const url = new URL(trimmed);
      return (url.searchParams.get("room") ?? "").trim().toUpperCase();
    }
  } catch {
    // Treat as plain room code
  }
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase();
}

export function getRoomIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const param = new URLSearchParams(window.location.search).get("room");
  return param ? parseRoomInput(param) : null;
}

export function setRoomIdInUrl(roomId: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (roomId) {
    url.searchParams.set("room", roomId);
  } else {
    url.searchParams.delete("room");
  }
  window.history.replaceState({}, "", url.toString());
}

export class UrRoomClient {
  private socket: WebSocket | null = null;
  private readonly roomId: string;
  private readonly callbacks: UrRoomCallbacks;

  constructor(roomId: string, callbacks: UrRoomCallbacks) {
    this.roomId = roomId;
    this.callbacks = callbacks;
  }

  connect(): void {
    this.callbacks.onStatusChange("connecting");
    const host = getPartyKitHost();
    const isLocal =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("0.0.0.0");
    const protocol = isLocal ? "ws" : "wss";
    const url = `${protocol}://${host}/parties/main/${encodeURIComponent(this.roomId)}`;

    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.addEventListener("open", () => {
        this.callbacks.onStatusChange("connected");
      });

      ws.addEventListener("message", (event) => {
        if (typeof event.data !== "string") return;
        try {
          const msg = JSON.parse(event.data) as ServerRoomMessage;
          if (msg.type === "room_info") {
            this.callbacks.onRoomInfo({
              roomId: msg.roomId,
              role: msg.role,
              playersConnected: msg.playersConnected,
              snapshot: msg.snapshot,
            });
          } else if (msg.type === "state_sync") {
            this.callbacks.onRemoteState(msg.snapshot, false);
          } else if (msg.type === "rematch") {
            this.callbacks.onRemoteState(msg.snapshot, true);
          }
        } catch {
          // Ignore malformed messages
        }
      });

      ws.addEventListener("error", () => {
        this.callbacks.onStatusChange("error");
      });

      ws.addEventListener("close", () => {
        this.callbacks.onStatusChange("disconnected");
      });
    } catch {
      this.callbacks.onStatusChange("error");
    }
  }

  sendState(snapshot: RemoteGameSnapshot, isRematch = false): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(
      JSON.stringify({
        type: isRematch ? "request_rematch" : "state_sync",
        snapshot,
      }),
    );
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}
