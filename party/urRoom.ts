import type { OnlineRole, RemoteGameSnapshot } from "../src/gameTypes.ts";

interface PartyConnection {
  id: string;
  send: (message: string) => void;
}

interface PartyRoom {
  id: string;
  broadcast: (message: string, without?: string[]) => void;
}

interface ClientMessage {
  type: "state_sync" | "request_rematch";
  snapshot?: RemoteGameSnapshot;
}

type ServerMessage =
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

export default class UrRoomServer {
  readonly room: PartyRoom;
  private roles = new Map<string, OnlineRole>();
  private connections = new Map<string, PartyConnection>();
  private latestSnapshot: RemoteGameSnapshot | null = null;

  constructor(room: PartyRoom) {
    this.room = room;
  }

  private getPlayerCount(): number {
    let count = 0;
    for (const role of this.roles.values()) {
      if (role === "black" || role === "white") count += 1;
    }
    return count;
  }

  private assignRole(connectionId: string): OnlineRole {
    const taken = new Set(this.roles.values());
    if (!taken.has("black")) {
      this.roles.set(connectionId, "black");
      return "black";
    }
    if (!taken.has("white")) {
      this.roles.set(connectionId, "white");
      return "white";
    }
    this.roles.set(connectionId, "spectator");
    return "spectator";
  }

  private broadcastRoomInfo(): void {
    const playersConnected = this.getPlayerCount();
    for (const [id, conn] of this.connections.entries()) {
      const role = this.roles.get(id) ?? "spectator";
      const payload: ServerMessage = {
        type: "room_info",
        roomId: this.room.id,
        role,
        playersConnected,
        snapshot: this.latestSnapshot,
      };
      conn.send(JSON.stringify(payload));
    }
  }

  onConnect(conn: PartyConnection): void {
    this.connections.set(conn.id, conn);
    this.assignRole(conn.id);
    this.broadcastRoomInfo();
  }

  onClose(conn: PartyConnection): void {
    this.connections.delete(conn.id);
    this.roles.delete(conn.id);
    this.broadcastRoomInfo();
  }

  onMessage(rawMessage: string, sender: PartyConnection): void {
    const senderRole = this.roles.get(sender.id) ?? "spectator";
    if (senderRole === "spectator") return;

    let parsed: ClientMessage | null = null;
    try {
      parsed = JSON.parse(rawMessage) as ClientMessage;
    } catch {
      return;
    }

    if (!parsed || !parsed.snapshot) return;

    if (parsed.type === "state_sync") {
      this.latestSnapshot = parsed.snapshot;
      const out: ServerMessage = {
        type: "state_sync",
        snapshot: parsed.snapshot,
      };
      this.room.broadcast(JSON.stringify(out), [sender.id]);
    } else if (parsed.type === "request_rematch") {
      this.latestSnapshot = parsed.snapshot;
      const out: ServerMessage = {
        type: "rematch",
        snapshot: parsed.snapshot,
      };
      this.room.broadcast(JSON.stringify(out), [sender.id]);
    }
  }
}
