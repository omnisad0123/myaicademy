/**
 * SimulatedApi — stands in for a future backend (F4).
 *
 * - Every call has an artificial 200–500 ms delay.
 * - When `failureMode` is on, roughly 1 call in 4 fails (throws).
 * - Every simulated WRITE is logged via the injected logger so a reviewer can
 *   count them (F5). This is the "network" the repository talks to; durable
 *   local persistence lives separately in the repository (localStorage).
 *
 * The UI never imports this class directly — it only sees the Repository
 * interface, so this implementation could be swapped for a real fetch client.
 */
const DELAY_MIN = 200;
const DELAY_MAX = 500;
const FAILURE_RATE = 0.25;

function randomDelay() {
  return DELAY_MIN + Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN));
}

export class SimulatedApi {
  /**
   * @param {object} opts
   * @param {boolean} opts.failureMode  enable the ~1/4 failure behaviour
   * @param {(entry:object)=>void} [opts.onWriteLog] called on every write
   * @param {()=>number} [opts.random]  injectable RNG (tests use a seeded one)
   */
  constructor({ failureMode = false, onWriteLog, random = Math.random } = {}) {
    this.failureMode = failureMode;
    this.onWriteLog = onWriteLog || (() => {});
    this.random = random;
    this.writeCount = 0;
  }

  setFailureMode(on) {
    this.failureMode = on;
  }

  async _trip(kind) {
    await new Promise((r) => setTimeout(r, randomDelay()));
    if (this.failureMode && this.random() < FAILURE_RATE) {
      const err = new Error(`Simulated network failure (${kind})`);
      err.simulated = true;
      throw err;
    }
  }

  /** Simulated read of bundled content (courses + lessons + enriched). */
  async fetchContent(payload) {
    await this._trip('read');
    return payload; // the repository passes the bundled JSON through
  }

  /** Simulated durable write. Logged + counted; may fail in failure mode. */
  async saveProgress(state) {
    await this._trip('write');
    this.writeCount += 1;
    const entry = { n: this.writeCount, at: new Date().toISOString(), state };
    this.onWriteLog(entry);
    return { ok: true, writeCount: this.writeCount };
  }
}
