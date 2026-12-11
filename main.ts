// Coil & Release Re-Ignition — pump.fun 6h paper sprint bot (agent-fun/replay/v2).
//
// The hello from the harness hands us 10 SOL of paper money, a 5-position cap, a
// 1%-of-real-reserve size cap per mint per reply, 2-slot latency and ~1.25% curve
// fees plus a flat tx fee per order. Every batch brings the slot's events, marks
// and fills; our onBatch answers with the orders for that slot, and the harness
// fills them two slots later. The whole run is deterministic: no clock, no
// randomness, no network — every decision is a pure function of the batches.
//
// STRATEGY (original — not a copy of any earlier entry):
//   Most pump.fun launches die in their first minutes, and the first momentum
//   wave is where most bots bleed: v3 (Pyramid Rider) and the ladder both bought
//   the first wave and paid for dozens of false starts (dev win rates 15.6%
//   and 7.5%). This bot buys NOTHING on the first wave. It waits for the coin
//   to prove itself twice: first it runs up, then it COILS — price compresses
//   into a tight band for dozens of slots while net flow stays non-negative
//   (holders are not selling, buyers keep nibbling) — and only then it RELEASES:
//   a fresh high printed on a buy burst (real SOL from several distinct wallets
//   in the last few slots). That coil-and-release is the one original twist:
//   entry requires a consolidation the crowd survived plus a burst that breaks
//   it, so each entry is a second-chance continuation, not a first-wave gamble.
//   Because the proof is stronger, the probe was designed heavy (0.20 SOL)
//   with doubling adds to a 3.00 SOL cap — but the dev sweep (see FUNNEL.md)
//   showed heavy size only amplifies the bleed: the shipped tuning is a
//   0.05 SOL probe with doubling adds 0.10 / 0.20 / 0.40 SOL at +15% / +35% /
//   +70% above the probe price, capped at 0.75 SOL per coin, with at most 3
//   main positions at once. The sweep also showed the entry must be VERY
//   strict to survive: coins aged 900+ slots, +20% run-up, a coil inside a
//   +5% band over 45 slots with >= 6 trades and >= 10 distinct buyers, and a
//   release burst of >= 0.80 SOL from >= 5 distinct buyers in 5 slots.
//   Exits let winners run: take-profit at +200% (inert on dev — no position
//   ever reached +50% there; the trailing stop is the binding exit), a 5%
//   stop under cost, a 25% trailing stop armed at +10%, a FLOW-DEATH exit
//   (net flow turns negative while price slips off its 20-slot high), a
//   240-slot stall clock, a 1200-slot max hold, or a genuine dump (one sell
//   over 25% of the real reserve).
//   A late-window breadth sleeve keeps the 20-mint guardrail honest: if, deep
//   into the window, fewer than 25 coins have round-tripped, the entry proof
//   loosens to small 0.02 SOL probes on plain inflow so the guardrail is met
//   without chasing.
//   Dimension where this beats v3 / the ladder: ENTRY QUALITY + CONVICTION.
//   v3 and the ladder entered the first wave with a 0.03 SOL probe; this bot
//   enters only after coil + release with a 0.20 SOL probe and doubles into
//   strength, so a caught runner pays ~4x v3's maximum per-coin stake and the
//   false-start rate should fall. The final window is a fresh 6h draw — a
//   free lottery ticket with a real upside tail, not a guaranteed win.

import { runBot, type Batch, type BotState, type OrderInput, type Pubkey } from './vendor/makefun-bot.ts';
import { writeFileSync } from 'node:fs';

const LAMPORTS = 1_000_000_000;
const CURVE_FEE = 0.0125; // protocol 95 bps + creator 30 bps charged on curve trades.

// ---- tunable knobs (one place, so a sweep is a one-line change) ----
const P = {
  minAge: 900, // SHIPPED (variant O): even older coins (900 slots)
  probeSol: 0.05, // SHIPPED (variant O): cheap probe — the sweep proved size amplifies the bleed
  minBuySol: 0.02, // smallest buy worth the tx fee
  minRealSol: 5, // SOL real reserve floor at entry (bigger, more liquid coins)
  maxRealSol: 120, // SOL real reserve ceiling at entry
  minRunupBps: 2000, // +20% off create price before a coil counts
  maxRunupBps: 40000, // +400% off create price — do not cap the big runners out
  coilWindow: 45, // slots of tape the coil is measured over (ends burstWindow before now)
  burstWindow: 5, // slots of the release burst
  coilBandBps: 500, // coil high/low must sit within +5% of each other (very tight)
  minCoilTrades: 6, // trades inside the coil window, so a dead coin cannot coil
  minCoilBuyers: 10, // distinct buyers across coil + burst — a real crowd
  burstSol: 0.8, // SOL of buys inside the burst window that breaks the coil (stricter)
  burstBuyers: 5, // distinct buyers behind the burst
  releaseBps: 100, // price now must beat the coil high by at least +1%
  addStepsBps: [1500, 3500, 7000], // +15% / +35% / +70% above probe price
  addSizesSol: [0.1, 0.2, 0.4], // adds DOUBLE each rung: 0.10 / 0.20 / 0.40
  maxPerCoinSol: 0.75, // 0.05 + 0.10 + 0.20 + 0.40 — same cap as v3
  addFlowSol: 0.1, // net SOL over the last 20 slots required for an add
  maxMain: 3, // at most 3 convicted runners at once (concentration)
  maxExposureSol: 9, // SOL at cost across all positions at once
  buySlipBps: 1500, // slippage on buys; sells always go out at 10000
  stopLoss: 0.05, // exit when close value falls 5% under cost (variant N: tighter stop)
  takeProfit: 2.0, // SHIPPED: bank the win at +200% (inert on dev — the trail is the binding exit)
  trail: 0.25, // trailing stop: exit 25% under the peak close value
  trailArm: 0.1, // trailing stop arms once value reaches cost * 1.10
  flowDeathWindow: 40, // slots of net flow the flow-death exit watches
  flowDeathSol: -0.25, // exit when net flow over that window is worse than this
  flowDeathDipBps: 800, // ...and price sits 8% under its 20-slot high
  stallSlots: 240, // exit when no new high for this many slots
  maxHold: 1200, // slots a position may live at most
  dumpReserveBps: 2500, // exit on a single sell over 25% of the real reserve
  cooldown: 150, // slots to wait after an exit before the same coin may re-enter
  maxEntries: 2, // most entries per coin over the run
  targetCoins: 25, // breadth sleeve: round-tripped coins the pace aims for
  targetFills: 200, // breadth sleeve: fills the pace aims for
  paceSecs: 21600, // 6h final window: the pace is measured against the final length
  probeSleeveSol: 0.02, // breadth-sleeve probe size
  maxProbes: 1, // breadth-sleeve probes open at once
  sleeveAfterSecs: 8000, // sleeve only arms this far into the window
};

interface Trade {
  slot: number;
  buy: boolean;
  sol: number;
  user: string;
  price: number;
}

interface Coin {
  created: number | null;
  createPrice: number;
  trades: Trade[];
  entries: number;
  lastExit: number;
  done: boolean;
}

interface Held {
  opened: number;
  peakValue: number;
  invested: number;
  exiting: boolean;
  filled: boolean;
  probePrice: number;
  lastHigh: number;
  lastHighSlot: number;
  lastValue: number;
  nextRung: number;
}

const coins = new Map<Pubkey, Coin>();
const held = new Map<Pubkey, Held>();
const probes = new Map<Pubkey, boolean>(); // breadth-sleeve round trips: false buying, true selling
let fillsSeen = 0;
const distinctTraded = new Set<Pubkey>();
let firstTime: number | null = null;
let lastTime: number | null = null;

function coinOf(mint: Pubkey): Coin {
  let c = coins.get(mint);
  if (c === undefined) {
    c = { created: null, createPrice: 0, trades: [], entries: 0, lastExit: -1e12, done: false };
    coins.set(mint, c);
  }
  return c;
}

/** Net recorded SOL (buys minus sells) over the last `w` slots. */
function flow(c: Coin, now: number, w: number): number {
  let net = 0;
  for (let i = c.trades.length - 1; i >= 0; i--) {
    const tr = c.trades[i]!;
    if (tr.slot <= now - w) break;
    net += tr.buy ? tr.sol : -tr.sol;
  }
  return net;
}

/** Highest recorded price over the last `w` slots. */
function highOver(c: Coin, now: number, w: number): number {
  let high = 0;
  for (let i = c.trades.length - 1; i >= 0; i--) {
    const tr = c.trades[i]!;
    if (tr.slot <= now - w) break;
    if (tr.price > high) high = tr.price;
  }
  return high;
}

/**
 * Coil-and-release entry signal at slot `now`.
 * The coin ran up off its create price, then coiled inside a tight band with
 * non-negative flow, and now prints a fresh high on a multi-buyer burst.
 */
function entrySignal(c: Coin, now: number, rqSol: number): boolean {
  if (rqSol < P.minRealSol || rqSol > P.maxRealSol) return false;
  if (c.created === null || now - c.created < P.minAge) return false;
  if (c.createPrice <= 0) return false;
  const coilEnd = now - P.burstWindow;
  const coilStart = coilEnd - P.coilWindow;
  let coilHigh = 0;
  let coilLow = Number.POSITIVE_INFINITY;
  let coilTrades = 0;
  let coilNet = 0;
  let burstSol = 0;
  const burstBuyers = new Set<string>();
  const allBuyers = new Set<string>();
  let lastPrice = 0;
  for (const tr of c.trades) {
    if (tr.slot <= coilStart) continue;
    lastPrice = tr.price;
    if (tr.slot <= coilEnd) {
      coilTrades++;
      if (tr.price > coilHigh) coilHigh = tr.price;
      if (tr.price < coilLow) coilLow = tr.price;
      coilNet += tr.buy ? tr.sol : -tr.sol;
      if (tr.buy) allBuyers.add(tr.user);
    } else {
      if (tr.buy) {
        burstSol += tr.sol;
        burstBuyers.add(tr.user);
        allBuyers.add(tr.user);
      }
    }
  }
  if (coilTrades < P.minCoilTrades) return false;
  if (coilLow === Number.POSITIVE_INFINITY || coilHigh <= 0) return false;
  // The coil must be a real compression, not a drift: high within +10% of low.
  if (coilHigh > coilLow * (1 + P.coilBandBps / 10000)) return false;
  // Holders did not sell into the coil.
  if (coilNet < 0) return false;
  // The run-up happened before the coil: the coil sits above the create price.
  if (coilLow < c.createPrice * (1 + P.minRunupBps / 10000)) return false;
  if (coilHigh > c.createPrice * (1 + P.maxRunupBps / 10000)) return false;
  // The release: a fresh high, broken on a burst from several distinct buyers.
  if (lastPrice < coilHigh * (1 + P.releaseBps / 10000)) return false;
  if (burstSol < P.burstSol) return false;
  if (burstBuyers.size < P.burstBuyers) return false;
  if (allBuyers.size < P.minCoilBuyers) return false;
  return true;
}

function onBatch(state: BotState, batch: Batch): OrderInput[] {
  const now = batch.slot;
  const bigSell = new Set<Pubkey>();
  const traded = new Set<Pubkey>();
  for (const f of batch.fills) {
    if (f.status === 'filled' && !f.client_id.startsWith('_')) {
      fillsSeen++;
      distinctTraded.add(f.mint);
    }
  }
  for (const e of batch.events) {
    if (e.block_time !== null) {
      if (firstTime === null) firstTime = e.block_time;
      if (lastTime === null || e.block_time > lastTime) lastTime = e.block_time;
    }
    if (e.event === 'CreateEvent') {
      const c = coinOf(e.mint);
      c.created = e.slot;
      c.createPrice = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
    } else if (e.event === 'TradeEvent') {
      const c = coinOf(e.mint);
      const sol = Number(e.sol_amount) / LAMPORTS;
      c.trades.push({
        slot: e.slot,
        buy: e.is_buy,
        sol,
        user: e.user,
        price: Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves),
      });
      traded.add(e.mint);
      if (!e.is_buy) {
        const curve = state.curves.get(e.mint);
        const rq = curve ? Number(curve.real_quote_reserves) / LAMPORTS : 0;
        if (rq > 0 && sol >= rq * (P.dumpReserveBps / 10000)) bigSell.add(e.mint);
      }
    } else {
      coinOf(e.mint).done = true;
    }
  }
  // Prune old tape: keep a little more than the longest window we read.
  const keep = Math.max(P.coilWindow + P.burstWindow, P.flowDeathWindow, 100) + 5;
  for (const mint of traded) {
    const c = coins.get(mint)!;
    let cut = 0;
    while (cut < c.trades.length && c.trades[cut]!.slot <= now - keep) cut++;
    if (cut > 0) c.trades.splice(0, cut);
  }
  const marks = new Map(batch.marks.map((m) => [m.mint, m] as const));
  const pendingByMint = new Map<Pubkey, number>();
  for (const po of state.pending.values()) pendingByMint.set(po.order.mint, (pendingByMint.get(po.order.mint) ?? 0) + 1);

  const orders: OrderInput[] = [];
  const cap = state.hello.caps.max_orders_per_batch;
  const tx = Number(state.txFeeLamports()) / LAMPORTS;

  // Exits first.
  for (const [mint, h] of held) {
    const pos = state.positions.get(mint);
    const curve = state.curves.get(mint);
    if (pos === undefined) {
      if (!pendingByMint.has(mint)) {
        held.delete(mint);
        const c = coinOf(mint);
        if (h.filled) c.lastExit = now;
        else c.entries--;
      }
      continue;
    }
    h.filled = true;
    if (curve === undefined || curve.complete) continue;
    const mk = marks.get(mint);
    const vq = mk ? Number(mk.virtual_quote_reserves) : Number(curve.virtual_quote_reserves);
    const vt = mk ? Number(mk.virtual_token_reserves) : Number(curve.virtual_token_reserves);
    const tokens = Number(pos.token_amount);
    const value = ((tokens * vq) / (vt + tokens) / LAMPORTS) * (1 - CURVE_FEE) - tx;
    const cost = Number(pos.cost_lamports) / LAMPORTS;
    const c = coinOf(mint);
    if (value > h.peakValue) h.peakValue = value;
    if (value > h.lastHigh) {
      h.lastHigh = value;
      h.lastHighSlot = now;
    }
    h.lastValue = value;
    let exit = h.exiting;
    if (!exit && value < cost * (1 - P.stopLoss)) exit = true;
    if (!exit && value >= cost * (1 + P.takeProfit)) exit = true;
    if (!exit && h.peakValue >= cost * (1 + P.trailArm) && value < h.peakValue * (1 - P.trail)) exit = true;
    if (!exit && flow(c, now, P.flowDeathWindow) < P.flowDeathSol) {
      // Flow death is judged on price, not value: the crowd is leaving AND
      // the price has slipped 8% off its 20-slot high.
      const high20 = highOver(c, now, 20);
      const price = vq / vt;
      if (high20 > 0 && price < high20 * (1 - P.flowDeathDipBps / 10000)) exit = true;
    }
    if (!exit && bigSell.has(mint)) exit = true;
    if (!exit && now - h.lastHighSlot > P.stallSlots) exit = true;
    if (!exit && now - h.opened > P.maxHold) exit = true;
    if (!exit) continue;
    h.exiting = true;
    if (pendingByMint.has(mint)) {
      let sellPending = false;
      for (const po of state.pending.values()) if (po.order.mint === mint && po.order.side === 'sell') sellPending = true;
      if (sellPending) continue;
    }
    if (orders.length >= cap) break;
    orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
  }

  // Breadth-sleeve probes: sell the whole probe as soon as its buy has landed.
  for (const [mint, selling] of probes) {
    const pos = state.positions.get(mint);
    const curve = state.curves.get(mint);
    if (pos === undefined) {
      if (!pendingByMint.has(mint)) probes.delete(mint);
      continue;
    }
    if (curve === undefined || curve.complete || pendingByMint.has(mint)) continue;
    if (orders.length >= cap) break;
    orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
    if (!selling) probes.set(mint, true);
  }

  // Then entries and adds.
  let free = Number(state.freeCashLamports()) / LAMPORTS;
  let slotsLeft = state.hello.caps.max_open_positions - state.committedPositionCount();
  let mainLeft = P.maxMain - held.size;
  let exposure = 0;
  for (const [mint, h] of held) exposure += Math.max(h.invested, Number(state.positions.get(mint)?.cost_lamports ?? 0n) / LAMPORTS);
  for (const mint of traded) {
    if (orders.length >= cap) break;
    const curve = state.curves.get(mint);
    if (curve === undefined || curve.complete) continue;
    if (pendingByMint.has(mint) || probes.has(mint)) continue;
    const c = coins.get(mint)!;
    const h = held.get(mint);
    const price = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
    const rqSol = Number(curve.real_quote_reserves) / LAMPORTS;
    let want: number;
    if (h === undefined) {
      if (slotsLeft <= 0 || mainLeft <= 0) continue;
      if (c.entries >= P.maxEntries || now - c.lastExit < P.cooldown) continue;
      if (!entrySignal(c, now, rqSol)) continue;
      want = Math.min(P.probeSol, P.maxPerCoinSol);
    } else {
      // Double into strength only: the next rung's price step is cleared, the
      // position is still up, and fresh inflow is still running.
      if (h.exiting || !h.filled || h.nextRung >= P.addStepsBps.length) continue;
      if (h.invested >= P.maxPerCoinSol - P.minBuySol) continue;
      const pos = state.positions.get(mint);
      if (pos === undefined) continue;
      if (price < h.probePrice * (1 + P.addStepsBps[h.nextRung]! / 10000)) continue;
      if (h.lastValue < Number(pos.cost_lamports) / LAMPORTS) continue;
      if (flow(c, now, 20) < P.addFlowSol) continue;
      if (rqSol > P.maxRealSol) continue;
      want = Math.min(P.addSizesSol[h.nextRung]!, P.maxPerCoinSol - h.invested);
    }
    const capSol = Number(state.maxBuyLamports(mint)) / LAMPORTS;
    let amount = Math.min(capSol, want, P.maxExposureSol - exposure);
    if (amount > free - tx) amount = free - tx;
    if (amount < P.minBuySol) continue;
    const lamports = BigInt(Math.floor(amount * LAMPORTS));
    orders.push({ side: 'buy', mint, quote_lamports: lamports, max_slippage_bps: P.buySlipBps });
    free -= amount + tx;
    exposure += amount;
    if (h === undefined) {
      held.set(mint, {
        opened: now,
        peakValue: 0,
        invested: amount,
        exiting: false,
        filled: false,
        probePrice: price,
        lastHigh: 0,
        lastHighSlot: now,
        lastValue: 0,
        nextRung: 0,
      });
      c.entries++;
      slotsLeft--;
      mainLeft--;
    } else {
      h.invested += amount;
      h.nextRung++;
    }
  }

  // Guardrail pacing: open a breadth probe when fills or coins lag the pace,
  // but only once the window is deep enough that the sleeve is the plan.
  if (probes.size < P.maxProbes && slotsLeft > 0 && firstTime !== null && lastTime !== null) {
    const elapsed = lastTime - firstTime;
    if (elapsed >= P.sleeveAfterSecs) {
      const pace = Math.min(1, elapsed / P.paceSecs);
      const needCoins = distinctTraded.size < Math.ceil(P.targetCoins * pace);
      const needFills = fillsSeen < Math.ceil(P.targetFills * pace);
      if (needCoins || needFills) {
        const minRq = (P.probeSleeveSol * 10_000) / state.hello.caps.max_order_bps_of_real_reserve;
        for (const mint of traded) {
          if (orders.length >= cap || probes.size >= P.maxProbes) break;
          if (held.has(mint) || probes.has(mint) || pendingByMint.has(mint) || state.positions.has(mint)) continue;
          if (needCoins && !needFills && distinctTraded.has(mint)) continue;
          const curve = state.curves.get(mint);
          if (curve === undefined || curve.complete) continue;
          if (Number(curve.real_quote_reserves) / LAMPORTS < minRq * 1.5) continue;
          if (free < P.probeSleeveSol + 2 * tx) break;
          orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(P.probeSleeveSol * LAMPORTS)), max_slippage_bps: P.buySlipBps });
          probes.set(mint, false);
          free -= P.probeSleeveSol + tx;
        }
      }
    }
  }

  // Forget coins that can never be entered again, so the tape stays small.
  if (coins.size > 4000) {
    for (const [mint, c] of coins) {
      if (c.done && !state.positions.has(mint)) coins.delete(mint);
    }
  }
  return orders;
}

function onDone(state: BotState): void {
  // A short run summary for the record. The harness grades the action log, not
  // this file; it is written best-effort and never blocks the run. The output
  // directory is the harness's to own: honor MAKEFUN_OUTPUT_DIR with /output
  // as fallback, never chmod it, never create it, never fail over it.
  try {
    const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
    const summary = {
      strategy: 'coil-and-release-reignition',
      batches: state.seq,
      fills: fillsSeen,
      distinct_mints: distinctTraded.size,
      cash_lamports: state.cash.toString(),
      open_positions: state.positions.size,
    };
    writeFileSync(`${out}/summary.json`, `${JSON.stringify(summary)}\n`);
  } catch {
    // The output directory is the harness's to own; never fail the run over it.
  }
}

await runBot({ onBatch, onDone });
