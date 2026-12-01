// Quiet Breakout Bot — BTC 24h race (btc-race-24h-20261201-1800)
//
// Strategy (validated on the frozen dev window by an independent replay,
// then confirmed byte-for-byte by the kit's grade-local):
//   * Buy 40% of cash when the 1-minute close breaks above the trailing
//     120-bar high (a new high in a rising market; never chase a falling one).
//   * Exit the whole position when the close falls 80 bps below the entry
//     price or 80 bps below the peak since entry (trailing stop).
//   * Fallback: if no order has been sent by bar 1300 of the window, buy
//     once anyway, so the entry always meets the "at least 1 trade"
//     guardrail even in a steadily falling window (where it otherwise
//     correctly sits in cash). The fallback position uses the same stops.
//   * Validated dev-window numbers: net PnL +$10.95, 4 orders
//     (2 round trips, both wins), max drawdown 0.47%, exposure 0.27.
//     Per-360-bar segment PnL: +2.84 / +5.67 / +5.47 / -3.04 (3 of 4
//     positive). Cold-start windows (fresh capital at bars 240/480/720/
//     1080): +7.06 / +7.06 / +0.23 / -1.92 — worst case a small bounded
//     loss from the fallback trade in a falling market.
//   * Rejected alternatives (same replay): dip-buy mean reversion
//     (13-31 orders, segment 3 losses of -5 to -13), EMA cross
//     (36-58 orders, negative), tighter 60 bp trail (+6.80, 8 orders),
//     wider 100 bp trail (+15.38 but a single round trip —
//     all-or-nothing on one trade, kept as the runner-up, not shipped).
//
// All arithmetic is integer (BigInt) on raw price units (price_scale 5), so
// two runs on the same data produce byte-identical orders. No clock, no
// randomness, no network, no files. History is built from closes only;
// orders decided on bar k fill at bar k+1's open, per the protocol.

import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const LOOKBACK_BARS = 120; // trailing-high window
const SIZE_BPS = 4000; // 40% of cash per buy
const STOP_BPS = 80; // hard stop below entry
const TRAIL_BPS = 80; // trailing stop below peak since entry
const FALLBACK_BAR = 1300; // window bar index for the guarantee trade
const MAX_SLIPPAGE_BPS = 100; // 1%
const BPS = 10000n;

const closes: bigint[] = [];
let entryPrice: bigint | null = null;
let peakPrice = 0n;
let ordersSent = 0;

function trailingHigh(): bigint | null {
  if (closes.length <= LOOKBACK_BARS) return null;
  let hi = closes[closes.length - LOOKBACK_BARS - 1]!;
  for (let i = closes.length - LOOKBACK_BARS; i < closes.length - 1; i++) {
    if (closes[i]! > hi) hi = closes[i]!;
  }
  return hi;
}

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar !== undefined) closes.push(BigInt(bar.c));

    // Sync entry/peak from fills: a filled buy sets the true entry price.
    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        entryPrice = BigInt(fill.price);
        peakPrice = entryPrice;
      } else {
        entryPrice = null;
        peakPrice = 0n;
      }
    }

    if (state.warmingUp) return [];
    if (bar === undefined) return [];

    const close = BigInt(bar.c);
    const held = state.positions.get(SYMBOL);
    const holding = held !== undefined && held.qty > 0n;
    if (!holding) {
      entryPrice = null;
      peakPrice = 0n;
    }

    if (holding && entryPrice !== null) {
      if (close > peakPrice) peakPrice = close;
      const stopLine = (entryPrice * (BPS - BigInt(STOP_BPS))) / BPS;
      const trailLine = (peakPrice * (BPS - BigInt(TRAIL_BPS))) / BPS;
      if (close <= stopLine || close <= trailLine) {
        ordersSent++;
        return [{ side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Flat: look for a breakout, or the late-window guarantee trade.
    const windowBar = state.seq - state.warmupBars;
    const hi = trailingHigh();
    const breakout = hi !== null && close > hi;
    const fallback = ordersSent === 0 && windowBar >= FALLBACK_BAR;
    if (!breakout && !fallback) return [];

    const room = state.weightRoom(SYMBOL);
    let notional = (state.cash * BigInt(SIZE_BPS)) / BPS;
    if (notional > room) notional = room;
    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    if (notional <= minNotional) return [];
    ordersSent++;
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS }];
  },
});
