import { randomUUID } from "node:crypto";
import { createServer, type Server, type Socket } from "node:net";
import { transaction, audit, type Pool } from "../db/db.js";
import { insertCompletedSshSessionRecord, type SessionEnd } from "./session-records.js";
import { consumeStepUpToken } from "../auth/stepup.js";
import { requireCabinetPermission, sshTransportPermission } from "./user-permissions.js";
import { Refused } from "./errors.js";

const host = "127.0.0.1";
const chunkBytes = 16_384;

class Transport {
  readonly id = randomUUID();
  readonly listener: Server;
  endpoint?: { host: string; port: number };
  openedAt!: Date;
  socket?: Socket;
  timer?: NodeJS.Timeout;
  lease?: NodeJS.Timeout;
  claimed = false;
  reading = false;
  writing = false;
  closed?: Promise<void>;
  /** Fired once the operator's socket connects, so a long-polling claim is released at once instead of on the agent's next poll. */
  onReady?: () => void;

  constructor(readonly cabinetId: string, readonly operatorId: string, readonly onClose: (reason: string) => void,
    makeListener: typeof createServer) {
    this.listener = makeListener({ pauseOnConnect: true }, socket => {
      const reason = this.closed ? "closed" : this.socket ? "client_already_connected" : !this.endpoint ? "open_pending" : null;
      if (reason) {
        this.log("connection_rejected", reason);
        socket.destroy();
        return;
      }
      this.socket = socket;
      socket.setNoDelay(true);
      socket.on("error", error => this.onClose(`client_socket_error:${(error as NodeJS.ErrnoException).code ?? "unknown"}`));
      socket.once("close", () => this.onClose("client_disconnected"));
      this.listener.close();
      this.log("connected", "operator_socket_accepted");
      this.onReady?.();
    });
  }

  log(event: string, reason: string): void {
    console.info("ssh.transport", { event, transportId: this.id, cabinetId: this.cabinetId, reason });
  }
}

/** Process-local, single-client relay for the development SSH operation. */
export class SshTransport {
  private readonly cabinets = new Map<string, Transport>();
  /** Per-cabinet waiters for a claim long-poll, released when that cabinet's operator socket connects. */
  private readonly ready = new Map<string, Set<() => void>>();
  private stopping = false;

  constructor(private readonly pool: Pool, private readonly reportError: (error: unknown) => void = console.error, readonly bypass = false,
    private readonly makeListener: typeof createServer = createServer) {}

  async open(operatorId: string, cabinetId: string, stepUpToken: string) {
    if (this.stopping || this.cabinets.size >= 8 || this.cabinets.has(cabinetId))
      throw new Refused("ssh_transport_busy", 409, "SSH transport is unavailable or already open");
    const session = new Transport(cabinetId, operatorId, reason => {
      void this.close(session, reason).catch(this.reportError);
    }, this.makeListener);
    session.onReady = () => this.signalReady(cabinetId);
    this.cabinets.set(cabinetId, session);
    try {
      const { endpoint, openedAt } = await transaction(this.pool, async tx => {
        if (!this.bypass) {
          await requireCabinetPermission(tx, operatorId, cabinetId, sshTransportPermission);
          await consumeStepUpToken(tx, stepUpToken, operatorId, sshTransportPermission, cabinetId);
        }
        const cabinet = await tx.query("SELECT id FROM cabinets WHERE id = $1 AND read_only = 0 AND demo_scenario IS NULL", [cabinetId]);
        if (!cabinet.rows.length) throw new Refused("ssh_transport_unavailable", 403, "a writable real cabinet is required");
        await new Promise<void>((resolve, reject) => {
          session.listener.once("error", reject);
          session.listener.listen({ host, port: 0 }, () => {
            session.listener.off("error", reject);
            session.listener.on("error", error => {
              this.reportError(error);
              if (session.endpoint) session.onClose("listener_error");
            });
            resolve();
          });
        });
        const address = session.listener.address();
        if (!address || typeof address === "string") throw new Error("SSH transport listener has no TCP address");
        const endpoint = { host, port: address.port };
        await audit(tx, { actorKind: "user", actorId: operatorId, action: "ssh.transport.open", targetKind: "cabinet",
          targetId: cabinetId, outcome: "succeeded", details: { transportId: session.id, endpoint, ...(this.bypass ? { bypass: true } : {}) } });
        const { rows: [clock] } = await tx.query<{ opened_at: Date }>("SELECT SYSUTCDATETIME() AS opened_at");
        return { endpoint, openedAt: clock!.opened_at };
      });
      session.openedAt = openedAt;
      session.endpoint = endpoint;
      session.log("opened", "authorization_committed");
      session.timer = setTimeout(() => session.onClose("expired"), 60_000);
      if (this.stopping) {
        await this.close(session, "platform_shutdown");
        throw new Refused("ssh_transport_unavailable", 503, "platform is shutting down");
      }
      return { transportId: session.id, endpoint };
    } catch (error) {
      if (!session.closed) {
        session.log("closed", error instanceof Refused ? error.code : "open_failed");
        session.listener.close();
        this.cabinets.delete(cabinetId);
      }
      throw error;
    }
  }

  /**
   * The agent claims a connected transport for its cabinet. It long-polls: when the operator's socket has not connected yet, the
   * request is held open until it does (or waitMs elapses), so the agent begins relaying the moment a session opens instead of on its
   * next poll. waitMs 0 keeps the old immediate behaviour (used by tests and any non-polling caller).
   */
  async claim(cabinetId: string, waitMs = 0, signal?: AbortSignal): Promise<string | null> {
    const deadline = Date.now() + waitMs;
    while (!this.stopping && !signal?.aborted) {
      const id = this.claimReady(cabinetId);
      if (id || Date.now() >= deadline) return id;
      await this.waitForReady(cabinetId, deadline - Date.now(), signal);
    }
    if (signal?.aborted) this.cabinets.get(cabinetId)?.log("claim_cancelled", "agent_request_closed");
    return null;
  }

  private claimReady(cabinetId: string): string | null {
    const session = this.cabinets.get(cabinetId);
    if (!session?.socket || session.socket.destroyed || session.claimed || session.closed) return null;
    session.claimed = true;
    session.log("claimed", "operator_socket_ready");
    clearTimeout(session.timer);
    session.timer = setTimeout(() => session.onClose("expired"), 30 * 60_000);
    session.lease = setTimeout(() => session.onClose("agent_timeout"), 20_000);
    return session.id;
  }

  /** Resolves when a socket-ready signal arrives for the cabinet, or after timeoutMs; the claim loop then re-checks and bounds itself. */
  private waitForReady(cabinetId: string, timeoutMs: number, abort?: AbortSignal): Promise<void> {
    return new Promise<void>(resolve => {
      const set = this.ready.get(cabinetId) ?? new Set<() => void>();
      this.ready.set(cabinetId, set);
      const finish = () => {
        clearTimeout(timer);
        abort?.removeEventListener("abort", finish);
        set.delete(finish);
        if (set.size === 0) this.ready.delete(cabinetId);
        resolve();
      };
      const timer = setTimeout(finish, Math.max(0, timeoutMs));
      set.add(finish);
      abort?.addEventListener("abort", finish, { once: true });
    });
  }

  private signalReady(cabinetId: string): void {
    const set = this.ready.get(cabinetId);
    if (set) for (const signal of [...set]) signal();
  }

  private active(cabinetId: string, transportId: string) {
    const session = this.cabinets.get(cabinetId);
    if (!session?.socket || !session.claimed || session.closed || session.id !== transportId)
      throw new Refused("not_found", 404, "no such SSH transport");
    return { session, socket: session.socket };
  }

  async receive(cabinetId: string, transportId: string): Promise<Buffer | null> {
    const { session, socket } = this.active(cabinetId, transportId);
    if (session.reading) throw new Refused("ssh_transport_busy", 409, "SSH receive already pending");
    session.lease?.refresh();
    session.reading = true;
    try {
      if (!socket.readableLength && !socket.destroyed && !socket.readableEnded) {
        await new Promise<void>(resolve => {
          const done = () => {
            clearTimeout(timer);
            socket.off("readable", done).off("close", done).off("end", done);
            resolve();
          };
          const timer = setTimeout(done, 5_000);
          socket.once("readable", done).once("close", done).once("end", done);
          socket.read(0);
        });
      }
      this.active(cabinetId, transportId);
      return socket.read(Math.min(socket.readableLength, chunkBytes)) as Buffer | null;
    } finally {
      session.reading = false;
    }
  }

  async send(cabinetId: string, transportId: string, data: Buffer): Promise<void> {
    const { session, socket } = this.active(cabinetId, transportId);
    if (session.writing) throw new Refused("ssh_transport_busy", 409, "SSH send already pending");
    session.writing = true;
    try {
      await new Promise<void>((resolve, reject) => {
        socket.write(data, error => error ? reject(error) : resolve());
      });
    } finally {
      session.writing = false;
    }
  }

  async disconnect(cabinetId: string, transportId: string): Promise<void> {
    await this.close(this.active(cabinetId, transportId).session, "agent_disconnected", true);
  }

  async end(operatorId: string, cabinetId: string, transportId: string): Promise<void> {
    const session = this.cabinets.get(cabinetId);
    if (!session?.endpoint || session.operatorId !== operatorId || session.id !== transportId)
      throw new Refused("not_found", 404, "no such SSH transport");
    await this.close(session, "operator_closed");
  }

  async shutdown(): Promise<void> {
    this.stopping = true;
    for (const cabinetId of this.ready.keys()) this.signalReady(cabinetId);
    await Promise.all([...this.cabinets.values()].filter(session => session.endpoint)
      .map(session => this.close(session, "platform_shutdown")));
  }

  private close(session: Transport, reason: string, flush = false): Promise<void> {
    if (session.closed) return session.closed;
    session.log("closed", reason);
    clearTimeout(session.timer);
    clearTimeout(session.lease);
    if (session.listener.listening) session.listener.close();
    if (flush) session.socket?.destroySoon();
    else session.socket?.destroy();
    const closed = transaction(this.pool, async tx => {
      const end: SessionEnd = reason === "expired" ? "idle" : reason === "agent_timeout" ? "error" : "explicit";
      await insertCompletedSshSessionRecord(tx, {
        id: session.id, cabinetId: session.cabinetId, operatorId: session.operatorId, openedAt: session.openedAt, end, reason,
      });
      await audit(tx, { actorKind: "user", actorId: session.operatorId,
        action: "ssh.transport.close", targetKind: "cabinet", targetId: session.cabinetId, outcome: "succeeded",
        details: { transportId: session.id, endpoint: session.endpoint, reason } });
    }).finally(() => this.cabinets.delete(session.cabinetId));
    session.closed = closed;
    return closed;
  }
}
