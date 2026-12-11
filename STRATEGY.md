# Coil & Release Re-Ignition — strategy notes

Campaign: Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins
(u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3, pumpfun-replay/v2).
Portfolio 10 SOL, max 5 open positions, max order 100 bps of real reserve,
max 16 orders/batch, latency 2 slots, fees ~95 bps protocol + 30 bps creator
+ 5000 base + 100000 priority lamports. Guardrails: round trip >= 0.01 SOL
on each of >= 20 distinct mints, max drawdown <= 50%. Scoring: net PnL on a
FRESH 6h final window; dev window is 24h, 1222 mints — dev is a sanity
signal only.

## What the predecessors taught us

- Safe bots lose: the first sprint's "safe" bot finished -0.33% and ranked
  469/2,148; the winner rode a few big movers with size (+96.6%, 16.5% max DD).
- v3 Pyramid Rider (dev -0.021 SOL, 15.6% win rate): probe 0.03, arithmetic
  adds, cap 0.75 SOL/coin, 25% TP, stall clock. The adds fired but the cap
  was too small to pay for the false starts.
- Ladder (dev -0.73 SOL, 7.5% win rate): probe 0.03, tripling adds, cap
  1.98 SOL/coin, no TP. The ladder was live (top 3 coins made 88% of gains)
  but the entry fired on the first second wave — too many false starts.

## This bot's idea

Buy NOTHING on the first wave. Entry needs three proofs in order:

1. RUN-UP: the coin already ran +10%..+400% off its create price.
2. COIL: price compresses inside a +10% band for 45 slots (ending 5 slots
   before now) with non-negative net flow and >= 4 trades — holders are
   not selling, buyers keep nibbling. The coil low must sit above the
   create price + 10%.
3. RELEASE: price now beats the coil high by >= 1% on a burst of >= 0.20 SOL
   of buys in the last 5 slots from >= 3 distinct buyers, with >= 5 distinct
   buyers across coil + burst.

Because the proof is stronger, the probe was DESIGNED heavy: 0.20 SOL
(6.7x the 0.03 SOL probes of v3 and the ladder). Adds DOUBLE each rung —
0.40 / 0.80 / 1.60 SOL at +15% / +35% / +70% above the probe price,
capped at 3.00 SOL per coin. BUT the dev sweep (11 variants, see FUNNEL.md)
showed heavy size only amplifies the bleed (variant A: -2.62 SOL): the
SHIPPED tuning is a 0.05 SOL probe with doubling adds 0.10 / 0.20 / 0.40
SOL, cap 0.75 SOL per coin, and a MUCH stricter entry — coins aged 900+
slots, +20% run-up, coil inside a +5% band over 45 slots with >= 6 trades
and >= 10 distinct buyers, release burst >= 0.80 SOL from >= 5 distinct
buyers in 5 slots. At most 3 main positions at once (max exposure 9 SOL).
Exits: 5% stop, take-profit +200% (inert on dev — the trail is the binding
exit), 25% trailing stop armed at +10%, flow-death exit, 240-slot stall
clock, 1200-slot max hold, dump exit.

## Exits (winners run on the trail, not a fixed target)

- 5% stop under cost (tight — the sweep showed a 20% stop lets false
  starts bleed; 5% cut dev loss from -0.115 to -0.101 at the same entry).
- Take-profit +200%: inert on dev (no position ever reached +50% there),
  kept so a final-window runner is not capped at +50%.
- 25% trailing stop, armed at +10%.
- FLOW-DEATH (the second original mechanism): net flow over the last 40
  slots turns negative (< -0.25 SOL) AND the live price sits 8% under its
  20-slot high — the crowd is leaving, not just a wick.
- Stall clock: no new high for 240 slots.
- Max hold 1200 slots; cooldown 150 slots; max 2 entries per coin.
- Genuine dump: one sell over 25% of the real reserve.

## Sweep lesson (the honest one)

Fees dominate the loss: in the shipped variant, curve + tx fees are
0.080 SOL of the -0.088 SOL dev loss — gross trading PnL is ≈ -0.008 SOL.
Every variant was dev-negative; stricter entries monotonically reduced the
bleed (H -0.168 → K -0.115 → N -0.101 → O -0.088) until it flattened
(P -0.085, statistically identical to O). Bigger size NEVER helped on dev
(A -2.62, C -1.30, I -0.24, L -0.15 — all worse than their small-size
twins). The shipped variant O sits at the knee of the strictness curve:
further strictness bought nothing, and O keeps more entry flow than P for
the fresh final draw. Dev is a sanity signal only — the final is a fresh
6h draw and the upside tail is the whole point.

## Breadth sleeve (guardrail insurance)

If, 8000 s into the window, fewer than 25 coins have round-tripped (paced
against the 6h final length), 0.02 SOL probes on plain inflow keep the
20-mint guardrail honest. Never fired on dev in the predecessors; it is
insurance for the shorter final window, not the strategy.

## Determinism

No clock, no randomness, no network, no environment reads except
MAKEFUN_OUTPUT_DIR (fallback /output) for a best-effort summary.json in
onDone. Iteration only over insertion-ordered maps fed by the batch stream.
Two grade-local runs must be byte-identical.
