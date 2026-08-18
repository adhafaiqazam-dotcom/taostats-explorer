"""
Extreme Panic Mean Reversion — Multi-Index Backtest Engine
==========================================================
Runs the strategy across all CSV files in the same directory and outputs
a single backtest_results.json consumed by the web dashboard.

Strategy Rules:
  Entry: Williams Vix Fix > 10.0  AND  Drawdown % <= -30.0%
         Execute at OPEN of next bar (T+1)
  Exit:  Williams Vix Fix < 3.0 (panic cooldown)
         Execute at OPEN of next bar (T+1)
  Sizing: scale = clamp(15 / max(WVF, 1), 0.20, 1.00)
          allocation = capital * scale
"""

import pandas as pd
import numpy as np
import json
import glob
import os
import sys
from datetime import datetime

# ── Configuration ──────────────────────────────────────────────────────────
WVF_THRESHOLD = 10.0
DRAWDOWN_THRESHOLD = -30.0
INITIAL_CAPITAL = 100_000.0
WVF_EXIT_THRESHOLD = 3.0

# ── Helpers ────────────────────────────────────────────────────────────────

def clamp(val, lo, hi):
    return max(lo, min(hi, val))


def run_backtest(df, initial_capital=INITIAL_CAPITAL):
    """Run the panic mean-reversion backtest on a single DataFrame."""
    df = df.copy()
    df['time'] = pd.to_datetime(df['time'])
    df = df.sort_values('time').reset_index(drop=True)

    # Signal generation
    df['entry_signal'] = (
        (df['Williams Vix Fix'] > WVF_THRESHOLD) &
        (df['Drawdown %'] <= DRAWDOWN_THRESHOLD)
    )
    df['exit_signal'] = df['Williams Vix Fix'] < WVF_EXIT_THRESHOLD

    capital = initial_capital
    in_trade = False
    position = 0.0
    entry_price = 0.0
    entry_date = None
    entry_scale = 0.0
    allocated_capital = 0.0
    trades = []

    # Daily equity tracking
    equity_dates = []
    equity_values = []

    for i in range(len(df) - 1):
        row = df.iloc[i]
        next_row = df.iloc[i + 1]

        if not in_trade:
            # Track equity (cash only when flat)
            equity_dates.append(row['time'].strftime('%Y-%m-%d'))
            equity_values.append(round(capital, 2))

            if row['entry_signal']:
                wvf = row['Williams Vix Fix']
                vol_scale = clamp(15.0 / max(wvf, 1.0), 0.20, 1.00)

                next_open = next_row['open']
                alloc = capital * vol_scale
                position = alloc / next_open
                entry_price = next_open
                entry_date = next_row['time']
                entry_scale = vol_scale
                allocated_capital = alloc
                in_trade = True
        else:
            # Track equity (mark-to-market using current close)
            mtm = capital + (row['close'] - entry_price) * position
            equity_dates.append(row['time'].strftime('%Y-%m-%d'))
            equity_values.append(round(mtm, 2))

            if row['exit_signal']:
                next_open = next_row['open']
                pnl = (next_open - entry_price) * position
                pnl_pct = (next_open - entry_price) / entry_price * 100.0
                capital += pnl

                holding_days = (next_row['time'] - entry_date).days

                trades.append({
                    'entry_date': entry_date.strftime('%Y-%m-%d'),
                    'exit_date': next_row['time'].strftime('%Y-%m-%d'),
                    'entry_price': round(entry_price, 2),
                    'exit_price': round(next_open, 2),
                    'pnl': round(pnl, 2),
                    'return_pct': round(pnl_pct, 2),
                    'holding_days': holding_days,
                    'scale_factor': round(entry_scale, 4),
                    'allocated_capital': round(allocated_capital, 2),
                })
                in_trade = False
                position = 0.0

    # If still in trade at end, mark-to-market with last close
    if in_trade:
        last_close = df.iloc[-1]['close']
        mtm = capital + (last_close - entry_price) * position
        equity_dates.append(df.iloc[-1]['time'].strftime('%Y-%m-%d'))
        equity_values.append(round(mtm, 2))
        # Record as open trade
        unrealized_pnl = (last_close - entry_price) * position
        unrealized_pct = (last_close - entry_price) / entry_price * 100.0
        trades.append({
            'entry_date': entry_date.strftime('%Y-%m-%d'),
            'exit_date': 'OPEN',
            'entry_price': round(entry_price, 2),
            'exit_price': round(last_close, 2),
            'pnl': round(unrealized_pnl, 2),
            'return_pct': round(unrealized_pct, 2),
            'holding_days': (df.iloc[-1]['time'] - entry_date).days,
            'scale_factor': round(entry_scale, 4),
            'allocated_capital': round(allocated_capital, 2),
            'status': 'OPEN'
        })

    # ── Summary Statistics ─────────────────────────────────────────────
    closed_trades = [t for t in trades if t.get('status') != 'OPEN']
    winners = [t for t in closed_trades if t['pnl'] > 0]
    losers = [t for t in closed_trades if t['pnl'] <= 0]

    total_return_pct = (capital - initial_capital) / initial_capital * 100.0

    # Max drawdown from equity curve
    eq = np.array(equity_values)
    running_max = np.maximum.accumulate(eq)
    drawdowns = (eq - running_max) / running_max * 100.0
    max_dd = float(np.min(drawdowns)) if len(drawdowns) > 0 else 0.0

    # Drawdown series for chart
    drawdown_series = [round(d, 2) for d in drawdowns.tolist()]

    # Sharpe (annualized, using daily equity returns)
    if len(equity_values) > 1:
        eq_series = pd.Series(equity_values)
        daily_returns = eq_series.pct_change().dropna()
        if daily_returns.std() > 0:
            sharpe = float((daily_returns.mean() / daily_returns.std()) * np.sqrt(252))
        else:
            sharpe = 0.0
    else:
        sharpe = 0.0

    # Profit factor
    gross_profit = sum(t['pnl'] for t in winners)
    gross_loss = abs(sum(t['pnl'] for t in losers))
    profit_factor = gross_profit / gross_loss if gross_loss > 0 else float('inf')

    # Max consecutive wins/losses
    def max_consecutive(trades_list, condition):
        max_streak = 0
        current = 0
        for t in trades_list:
            if condition(t):
                current += 1
                max_streak = max(max_streak, current)
            else:
                current = 0
        return max_streak

    max_consec_wins = max_consecutive(closed_trades, lambda t: t['pnl'] > 0)
    max_consec_losses = max_consecutive(closed_trades, lambda t: t['pnl'] <= 0)

    avg_holding = np.mean([t['holding_days'] for t in closed_trades]) if closed_trades else 0
    avg_win = np.mean([t['return_pct'] for t in winners]) if winners else 0
    avg_loss = np.mean([t['return_pct'] for t in losers]) if losers else 0
    best_trade = max((t['return_pct'] for t in closed_trades), default=0)
    worst_trade = min((t['return_pct'] for t in closed_trades), default=0)

    # ── Signal overlay data for price chart ────────────────────────────
    price_data = []
    for _, row in df.iterrows():
        price_data.append({
            'date': row['time'].strftime('%Y-%m-%d'),
            'open': round(float(row['open']), 2),
            'close': round(float(row['close']), 2),
            'high': round(float(row['high']), 2),
            'low': round(float(row['low']), 2),
            'ma': round(float(row['Multi-Timeframe Moving Avg']), 2) if pd.notna(row['Multi-Timeframe Moving Avg']) else None,
            'wvf': round(float(row['Williams Vix Fix']), 2) if pd.notna(row['Williams Vix Fix']) else None,
            'dd': round(float(row['Drawdown %']), 2) if pd.notna(row['Drawdown %']) else None,
            'entry_signal': bool(row['entry_signal']),
            'exit_signal': bool(row['exit_signal']),
        })

    summary = {
        'initial_capital': initial_capital,
        'final_capital': round(capital, 2),
        'total_return_pct': round(total_return_pct, 2),
        'total_trades': len(closed_trades),
        'open_trades': len(trades) - len(closed_trades),
        'winners': len(winners),
        'losers': len(losers),
        'win_rate': round(len(winners) / len(closed_trades) * 100, 1) if closed_trades else 0,
        'profit_factor': round(profit_factor, 2) if profit_factor != float('inf') else 'Inf',
        'max_drawdown_pct': round(max_dd, 2),
        'sharpe_ratio': round(sharpe, 2),
        'avg_holding_days': round(avg_holding, 1),
        'avg_win_pct': round(avg_win, 2),
        'avg_loss_pct': round(avg_loss, 2),
        'best_trade_pct': round(best_trade, 2),
        'worst_trade_pct': round(worst_trade, 2),
        'max_consecutive_wins': max_consec_wins,
        'max_consecutive_losses': max_consec_losses,
        'gross_profit': round(gross_profit, 2),
        'gross_loss': round(gross_loss, 2),
    }

    return {
        'summary': summary,
        'trades': trades,
        'equity_curve': {'dates': equity_dates, 'values': equity_values},
        'drawdown_series': {'dates': equity_dates, 'values': drawdown_series},
        'price_data': price_data,
    }


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    csv_files = sorted(glob.glob(os.path.join(script_dir, '*.csv')))

    if not csv_files:
        print("ERROR: No CSV files found in", script_dir)
        sys.exit(1)

    print(f"Found {len(csv_files)} CSV file(s):")
    for f in csv_files:
        print(f"  - {os.path.basename(f)}")

    results = {}

    for csv_path in csv_files:
        name = os.path.basename(csv_path)
        # Create a short key: "KRX_KOSPI" from "KRX_KOSPI, 1D.csv"
        short_key = name.replace(', 1D.csv', '').replace(',1D.csv', '')

        print(f"\n{'='*60}")
        print(f"Running backtest: {short_key}")
        print(f"{'='*60}")

        df = pd.read_csv(csv_path)
        print(f"  Loaded {len(df)} rows ({df['time'].iloc[0]} -> {df['time'].iloc[-1]})")

        result = run_backtest(df)
        results[short_key] = result

        s = result['summary']
        print(f"  Trades:       {s['total_trades']} closed, {s['open_trades']} open")
        print(f"  Win Rate:     {s['win_rate']}%")
        print(f"  Total Return: {s['total_return_pct']}%")
        print(f"  Final Cap:    ${s['final_capital']:,.2f}")
        print(f"  Max DD:       {s['max_drawdown_pct']}%")
        print(f"  Sharpe:       {s['sharpe_ratio']}")
        print(f"  Profit Factor:{s['profit_factor']}")

    # ── Write JSON output ──────────────────────────────────────────────
    output_path = os.path.join(script_dir, 'backtest_results.json')
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump({
            'generated_at': datetime.now().isoformat(),
            'strategy': 'Extreme Panic Mean Reversion',
            'version': '1.0.0',
            'parameters': {
                'wvf_threshold': WVF_THRESHOLD,
                'drawdown_threshold': DRAWDOWN_THRESHOLD,
                'wvf_exit_threshold': WVF_EXIT_THRESHOLD,
                'initial_capital': INITIAL_CAPITAL,
            },
            'indices': results,
        }, f, indent=2, default=str)

    print(f"\n[OK] Results saved to: {output_path}")
    print(f"   File size: {os.path.getsize(output_path) / 1024:.1f} KB")


if __name__ == '__main__':
    main()
