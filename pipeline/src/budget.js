/**
 * Budget guard (B6).
 *
 * Enforces a configurable ceiling on tokens (or requests). Before each
 * generation we ask `canAfford(estimate)`; if the next call would exceed the
 * ceiling we stop cleanly and report progress so far rather than overspending.
 *
 * Unit is configurable: set BUDGET_UNIT=requests to count calls instead of
 * estimated tokens.
 */
export class Budget {
  constructor({ ceiling, unit = 'tokens' }) {
    this.ceiling = ceiling; // Infinity means "no limit"
    this.unit = unit;
    this.spent = 0;
  }

  canAfford(cost) {
    return this.spent + cost <= this.ceiling;
  }

  charge(cost) {
    this.spent += cost;
  }

  get remaining() {
    return this.ceiling === Infinity ? Infinity : this.ceiling - this.spent;
  }
}

/** Cheap token estimate: ~4 chars/token, plus fixed overhead for the prompt. */
export function estimateTokens(text) {
  return Math.ceil((text || '').length / 4) + 200;
}
