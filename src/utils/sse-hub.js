/**
 * Lightweight in-memory Server-Sent Events hub keyed by authenticated userId.
 */
class SSEHub {
  constructor() {
    this.clients = new Map();
  }

  subscribe(userId, res, req) {
    const key = String(userId);
    req?.socket?.setTimeout?.(0);
    res?.setTimeout?.(0);
    if (!this.clients.has(key)) {
      this.clients.set(key, new Set());
    }
    const streamSet = this.clients.get(key);
    streamSet.add(res);

    this._writeFrame(res, "connected", {
      status: "STREAM_CONNECTED",
      userId: key,
      timestamp: new Date().toISOString(),
    });

    const keepAlive = setInterval(() => {
      try {
        if (!res.writableEnded) {
          res.write(": ping\n\n");
        }
      } catch {
        cleanup();
      }
    }, 25000);
    if (typeof keepAlive.unref === "function") keepAlive.unref();

    const cleanup = () => {
      clearInterval(keepAlive);
      streamSet.delete(res);
      if (streamSet.size === 0) {
        this.clients.delete(key);
      }
    };

    if (req && typeof req.on === "function") {
      req.on("close", cleanup);
    }
    if (typeof res.on === "function") {
      res.on("close", cleanup);
    }

    return cleanup;
  }

  publish(userId, eventName, payload) {
    const key = String(userId || "");
    const streamSet = this.clients.get(key);
    if (!streamSet || streamSet.size === 0) return 0;

    let delivered = 0;
    for (const res of Array.from(streamSet)) {
      if (res.writableEnded) {
        streamSet.delete(res);
        continue;
      }
      if (this._writeFrame(res, eventName, payload)) {
        delivered += 1;
      } else {
        streamSet.delete(res);
      }
    }
    if (streamSet.size === 0) {
      this.clients.delete(key);
    }
    return delivered;
  }

  _writeFrame(res, eventName, payload) {
    try {
      const data = JSON.stringify(payload || {});
      res.write(`event: ${eventName}\ndata: ${data}\n\n`);
      return true;
    } catch {
      return false;
    }
  }

  getConnectionCount(userId) {
    if (!userId) {
      let total = 0;
      for (const s of this.clients.values()) total += s.size;
      return total;
    }
    return this.clients.get(String(userId))?.size || 0;
  }
}

module.exports = new SSEHub();
module.exports.SSEHub = SSEHub;
