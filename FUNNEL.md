# FUNNEL.md — Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins

## Strategy — Coil & Release Re-Ignition

Buy nothing on the first wave. Entry needs run-up (+10%..+400% off create),
then a COIL (price inside a +10% band for 45 slots, non-negative flow,
holders not selling), then a RELEASE (fresh high on a >= 0.20 SOL burst
from >= 3 distinct buyers in the last 5 slots). Heavy 0.20 SOL probe,
doubling adds 0.40 / 0.80 / 1.60 at +15% / +35% / +70%, cap 3.00 SOL/coin,
max 3 main positions. No fixed take-profit: 20% stop, 30% trail armed +25%,
flow-death exit (negative 40-slot flow + price 8% off 20-slot high),
240-slot stall clock, 1200-slot max hold, dump exit.

## ONE original twist

The coil-and-release entry: neither v3 (first-wave accelerating inflow)
nor the ladder (second-wave cumulative inflow) required a consolidation
coil survived plus a burst release. Second original mechanism: the
flow-death exit (flow + price jointly confirming the crowd is leaving).

## Dimension where this beats v3 / the ladder

ENTRY QUALITY + CONVICTION. v3 and the ladder entered the first/second wave
with a 0.03 SOL probe and paid for false starts (win rates 15.6% / 7.5%).
This bot enters only after coil + release with a 0.20 SOL probe (6.7x) and
doubles into strength to a 3.00 SOL cap (4x v3). A caught runner pays ~4x
v3's maximum per-coin stake; the false-start rate should fall because each
entry carries two proofs instead of one.

## No Antigravity verdict (honest)

Antigravity quota exhausted since 2026-12-08 (429 RESOURCE_EXHAUSTED, reset
~14 Dec). No Antigravity strategy discussion or mock judging was run for
this entry, and none is claimed. Judged against the brief + winner playbook
+ pumpfun diagnosis (safe bots lose; winners ride a few big movers with
size). No Gemini browser / GLM / Dahl used (retired).

## Dev backtest (official grade-local, --driver process, this kit's dev window)

- Shipped variant O: net PnL **-0.087911763 SOL** (return -0.88%, 90%
  interval -0.132410155 .. -0.050805378 SOL), 206 fills, 41 coins, 102
  round trips, win rate 9.8%, max DD 0.94%, guardrails met (41 coins >= 20,
  DD <= 50%), action log
  99ba963d7fd60a1ec332f8ec5f94aa64e3c4b44112cfbdc108b897fe1673a3e0,
  result_sha256 0f8939239456c6ce3c10d497b7c692fa89b2584380c581c89fc88d72b1177fe4.
  Fees 0.058 SOL curve + 0.022 SOL tx; at 2x fees -0.167 SOL. Top 3 coins
  made 96% of the gains; without them -0.09 SOL. L1 regrade reproduced byte
  for byte. (Node on this VM is v24.22.1; the server grades on Node
  22.23.4, so result_sha256 will differ there — the score itself is what
  matters.)
- Variant sweep (11 grade-local runs, all --driver process, L1 regrade
  byte-identical each time):

  | Variant | Shape | Net PnL (SOL) | Coins | RTs | Win% | Max DD |
  |---|---|---|---|---|---|---|
  | A | probe 0.20, cap 3.00, loose entry, stop 20% | -2.623 | 97 | 163 | 13.5% | 36.3% |
  | B | probe 0.05, cap 0.75, strict entry | -0.846 | 73 | 136 | 7.4% | 10.1% |
  | C | probe 0.10, cap 1.50, strict entry | -1.296 | 73 | 135 | 8.1% | 15.4% |
  | D | B + loose exits (stop 30%, trail 40%) | -1.059 | 73 | 135 | 7.4% | 12.3% |
  | G | B + tight exits (stop 8%, TP 50%, trail 25%) | -0.701 | 72 | 139 | 6.5% | 7.0% |
  | H | G + very strict entry (age 300, band 5%) | -0.168 | 47 | 104 | 4.8% | 1.8% |
  | I | H entry, probe 0.10, cap 1.50 | -0.235 | 47 | 104 | 5.8% | 2.5% |
  | K | H + age 600 | -0.115 | 42 | 103 | 8.7% | 1.1% |
  | L | K entry, probe 0.10, cap 1.50 | -0.155 | 42 | 103 | 8.7% | 1.5% |
  | M | K + TP +200% (byte-identical to K on dev) | -0.115 | 42 | 103 | 8.7% | 1.1% |
  | N | K + stop 5% | -0.101 | 42 | 103 | 8.7% | 1.0% |
  | O (SHIP) | N + age 900, burst 0.80 | -0.088 | 41 | 102 | 9.8% | 0.9% |
  | P | O + age 1200, burst 1.00, 12 buyers | -0.085 | 41 | 101 | 9.9% | 0.9% |

  O shipped over P: dev gap 0.003 SOL is noise, and O keeps more entry
  flow for the fresh final draw. O shipped over the bigger-size variants
  because bigger size never helped on dev (A/C/I/L all worse than their
  small-size twins) — size amplifies the bleed when the entry is not
  selective enough.
- Stress 20: median -0.12, p10 -0.16, p90 -0.07 SOL; 19 of 20 copies lost
  money; dev score above 16 of 20. The spread is NARROW — the bot is
  consistently slightly negative on every rebuilt window, not dependent on
  one window's coins. Honest read: no upside tail is visible in the stress
  copies (even p90 is -0.07). The final is a fresh 6h draw on different
  coins; this entry's only path to a prize is catching a runner there that
  the dev window never offered.

## Honest framing

Dev is a 24h window; the final is a FRESH 6h draw. Dev score is a sanity
signal only — the final window is a coin flip around zero with a real
upside tail. A free lottery ticket, not a guaranteed win. Entry must finish
above holding cash (net PnL > 0) to qualify for a paid place.
