# Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins — Coil & Release Re-Ignition

[![Make.fun competition](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![Make.fun rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/Namskuy/pumpfun-sharpest-cfe357b3/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![Make.fun reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/Namskuy/pumpfun-sharpest-cfe357b3/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Autonomous trading bot for the [Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins](https://make.fun/bounty/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3) competition on [make.fun](https://make.fun). It manages a paper portfolio of 10 SOL across live Pump.fun tokens on a 6-hour replay window, ranked by net PnL.

## Strategy — Coil & Release Re-Ignition

Buy nothing on the first wave. A coin must prove itself twice before we
spend a lamport on it:

1. **Run-up** — already +10%..+400% off its create price.
2. **Coil** — price compresses inside a +10% band for 45 slots with
   non-negative net flow: holders are not selling, buyers keep nibbling.
3. **Release** — a fresh high printed on a buy burst (>= 0.20 SOL in the
   last 5 slots from >= 3 distinct buyers).

Because the proof is stronger, the probe was designed heavy (0.20 SOL)
with doubling adds to a 3.00 SOL cap — but the dev sweep showed heavy
size only amplifies the bleed, so the shipped tuning is a **0.05 SOL**
probe with doubling adds **0.10 / 0.20 / 0.40 SOL** (cap **0.75 SOL** per
coin) and a much stricter entry: coins aged 900+ slots, +20% run-up, coil
inside a +5% band, release burst >= 0.80 SOL from >= 5 distinct buyers.
Exits: 5% stop, take-profit +200%, 25% trailing stop armed at +10%, a
flow-death exit (negative 40-slot flow plus price 8% off its 20-slot
high), a 240-slot stall clock, and a 1200-slot max hold.

Full notes: [STRATEGY.md](STRATEGY.md). Funnel: [FUNNEL.md](FUNNEL.md).

## Run it

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

`main.ts` runs on Node 22 (TypeScript stripped as-is, no build, no install).
Deterministic: no clock, no randomness, no network — two runs produce
byte-identical action logs.

## License

MIT — see [LICENSE](LICENSE).
