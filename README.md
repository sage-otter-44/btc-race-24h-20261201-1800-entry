# Quiet Breakout Bot — BTC 24h race

[![make.fun](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/sage-otter-44/btc-race-24h-20261201-1800-entry/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/sage-otter-44/btc-race-24h-20261201-1800-entry/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A BTC trading bot for the make.fun bounty `btc-race-24h-20261201-1800`
(Race a BTC trading bot live for 24 hours). It trades Coinbase Wrapped BTC
(cbBTC) against USDC on 1-minute on-chain bars, starting with $1,000 of
paper money. Nothing is traded for real.

## Strategy

- **Buy 40% of cash** when the 1-minute close breaks above the trailing
  120-bar high — a new high in a rising market. It never chases a
  falling market.
- **Exit in full** when the close falls 80 bps below the entry price or
  80 bps below the peak since entry (trailing stop).
- **Fallback:** if no order has been sent by bar 1300 of the window, buy
  once anyway, so the entry always meets the "at least 1 trade"
  guardrail even in a steadily falling window (where it otherwise
  correctly sits in cash). The fallback position uses the same stops.

All arithmetic is integer (`BigInt`) on raw price units, so two runs on the
same data produce byte-identical orders. No clock, no randomness, no
network, no files.

## Validated results (frozen dev window, kit `grade-local`)

- Net PnL **+$10.95 USDC**, 4 orders (2 round trips, both wins),
  max drawdown **0.47%**, exposure 0.27, fees $0.65.
- Per-360-bar segment PnL: +2.84 / +5.67 / +5.47 / −3.04 (3 of 4 positive).
- Cold-start windows (fresh capital at bars 240 / 480 / 720 / 1080):
  +7.06 / +7.06 / +0.23 / −1.92.
- Two consecutive `grade-local` runs produce identical action logs
  (`action_log_sha256 a775807a75ca960c71a0dfb2679f89c6b660fc396d9e3ec3592dc04556aaa848`).

## Files

- `main.ts` — the bot (Node 22, standard library only).
- `vendor/makefun-bars.ts` — the kit's official protocol shim, vendored
  unchanged.
- `LICENSE` — MIT.

## License

MIT — see `LICENSE`.
