import type { Room } from "trystero";
import type { OnlineRole, RemoteGameSnapshot } from "./gameTypes";

export type RoomConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export interface UrRoomCallbacks {
  onStatusChange: (status: RoomConnectionStatus) => void;
  onRoomInfo: (info: {
    roomId: string;
    role: OnlineRole;
    playersConnected: number;
    snapshot: RemoteGameSnapshot | null;
  }) => void;
  onRemoteState: (snapshot: RemoteGameSnapshot, isRematch: boolean) => void;
  getSnapshot: () => RemoteGameSnapshot;
}

type HelloPayload = {
  isCreator: boolean;
  peerId: string;
};

type SyncPayload = {
  snapshotJson: string;
  isRematch: boolean;
};

const APP_ID = "ur-sint-dev-v1";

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
  private room: Room | null = null;
  private sendSync: ((payload: SyncPayload, target?: string) => void) | null =
    null;
  private readonly roomId: string;
  private readonly isCreator: boolean;
  private readonly callbacks: UrRoomCallbacks;
  private peerInfos = new Map<string, HelloPayload>();
  private localPeerId = "";
  private currentRole: OnlineRole = "black";
  private disposed = false;

  constructor(roomId: string, isCreator: boolean, callbacks: UrRoomCallbacks) {
    this.roomId = roomId;
    this.isCreator = isCreator;
    this.callbacks = callbacks;
  }

  private resolveRole(): OnlineRole {
    const participants: HelloPayload[] = [
      { isCreator: this.isCreator, peerId: this.localPeerId },
      ...this.peerInfos.values(),
    ];

    participants.sort((a, b) => {
      if (a.isCreator !== b.isCreator) {
        return a.isCreator ? -1 : 1;
      }
      return a.peerId.localeCompare(b.peerId);
    });

    const myIndex = participants.findIndex(
      (p) => p.peerId === this.localPeerId,
    );
    if (myIndex === 0) return "black";
    if (myIndex === 1) return "white";
    return "spectator";
  }

  private notifyRoomInfo(snapshot: RemoteGameSnapshot | null = null): void {
    this.currentRole = this.resolveRole();
    const playersConnected = Math.min(2, 1 + this.peerInfos.size);
    this.callbacks.onRoomInfo({
      roomId: this.roomId,
      role: this.currentRole,
      playersConnected,
      snapshot,
    });
  }

  async connect(): Promise<void> {
    this.callbacks.onStatusChange("connecting");
    try {
      const { joinRoom } = await import("trystero");
      if (this.disposed) return;

      const room = joinRoom({ appId: APP_ID }, this.roomId);
      this.room = room;
      const selfInfo = await room.getSelf();
      if (this.disposed) return;
      this.localPeerId = selfInfo.peerId;

      const helloAction = room.makeAction<HelloPayload>("hello");
      const syncAction = room.makeAction<SyncPayload>("sync");
      this.sendSync = (payload, target) => {
        void syncAction.send(payload, target ? { target } : undefined);
      };

      helloAction.onMessage((payload, context) => {
        if (this.disposed) return;
        this.peerInfos.set(context.peerId, {
          isCreator: Boolean(payload.isCreator),
          peerId: payload.peerId || context.peerId,
        });
        this.notifyRoomInfo(null);
        if (this.currentRole === "black") {
          void syncAction.send(
            {
              snapshotJson: JSON.stringify(this.callbacks.getSnapshot()),
              isRematch: false,
            },
            { target: context.peerId },
          );
        }
      });

      syncAction.onMessage((payload) => {
        if (this.disposed || !payload?.snapshotJson) return;
        try {
          const snapshot = JSON.parse(
            payload.snapshotJson,
          ) as RemoteGameSnapshot;
          this.callbacks.onRemoteState(snapshot, Boolean(payload.isRematch));
        } catch {
          // Ignore malformed remote payloads
        }
      });

      room.onPeerJoin(({ peerId }) => {
        if (this.disposed) return;
        void helloAction.send(
          { isCreator: this.isCreator, peerId: this.localPeerId },
          { target: peerId },
        );
        this.notifyRoomInfo(null);
      });

      room.onPeerLeave(({ peerId }) => {
        if (this.disposed) return;
        this.peerInfos.delete(peerId);
        this.notifyRoomInfo(null);
      });

      this.callbacks.onStatusChange("connected");
      this.notifyRoomInfo(null);
    } catch {
      if (!this.disposed) {
        this.callbacks.onStatusChange("error");
      }
    }
  }

  sendState(snapshot: RemoteGameSnapshot, isRematch = false): void {
    if (!this.sendSync || this.disposed) return;
    this.sendSync({ snapshotJson: JSON.stringify(snapshot), isRematch });
  }

  disconnect(): void {
    this.disposed = true;
    this.sendSync = null;
    this.peerInfos.clear();
    if (this.room) {
      void this.room.leave();
      this.room = null;
    }
  }
}
