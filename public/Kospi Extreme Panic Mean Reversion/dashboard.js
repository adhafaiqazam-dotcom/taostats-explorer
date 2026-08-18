/* ═══════════════════════════════════════════════════════════════════════
   Extreme Panic Mean Reversion — Dashboard Logic
   Loads backtest_results.json and renders charts, KPIs, and tables
   ═══════════════════════════════════════════════════════════════════════ */

// ── Global State ────────────────────────────────────────────────────────
let DATA = null;
let CHARTS = {};
let ACTIVE_TAB = null;

const INDEX_META = {
  'KRX_KOSPI': { label: 'KOSPI', flag: '🇰🇷', color: '#818cf8', colorRgb: '129,140,248' },
  'BATS_THD':  { label: 'THD',   flag: '🇹🇭', color: '#34d399', colorRgb: '52,211,153' },
  'ICMARKETS_STOXX50': { label: 'STOXX 50', flag: '🇪🇺', color: '#fbbf24', colorRgb: '251,191,36' },
  'SPCFD_SPX': { label: 'S&P 500', flag: '🇺🇸', color: '#f87171', colorRgb: '248,113,113' },
};

// ── Initialization ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const res = await fetch('backtest_results.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    DATA = await res.json();
    renderDashboard();
  } catch (e) {
    document.getElementById('loading').innerHTML = `
      <div class="no-trades">
        <div class="no-trades-icon">⚠️</div>
        <div class="no-trades-title">Failed to load data</div>
        <div class="no-trades-desc">${e.message}. Run backtest.py first to generate backtest_results.json</div>
      </div>`;
  }
});

// ── Render Dashboard ────────────────────────────────────────────────────
function renderDashboard() {
  document.getElementById('loading').style.display = 'none';
  document.getElementById('dashboard-content').style.display = 'block';

  // Render params box
  const params = DATA.parameters;
  document.getElementById('params-box').innerHTML = `
    <div class="param-item">
      <span class="param-label">WVF Entry</span>
      <span class="param-value">&gt; ${params.wvf_threshold}</span>
    </div>
    <div class="param-item">
      <span class="param-label">Drawdown</span>
      <span class="param-value">≤ ${params.drawdown_threshold}%</span>
    </div>
    <div class="param-item">
      <span class="param-label">WVF Exit</span>
      <span class="param-value">&lt; ${params.wvf_exit_threshold || 3.0}</span>
    </div>
    <div class="param-item">
      <span class="param-label">Initial Capital</span>
      <span class="param-value">$${formatNum(params.initial_capital)}</span>
    </div>
    <div class="param-item">
      <span class="param-label">Generated</span>
      <span class="param-value">${new Date(DATA.generated_at).toLocaleDateString()}</span>
    </div>
  `;

  // Build tabs
  const tabsEl = document.getElementById('index-tabs');
  const keys = Object.keys(DATA.indices);
  keys.forEach((key, idx) => {
    const meta = INDEX_META[key] || { label: key, flag: '📊', color: '#818cf8' };
    const s = DATA.indices[key].summary;
    const btn = document.createElement('button');
    btn.className = 'tab' + (idx === 0 ? ' active' : '');
    btn.dataset.index = key;
    btn.innerHTML = `${meta.flag} ${meta.label} <span class="tab-trades">${s.total_trades}T</span>`;
    btn.addEventListener('click', () => switchTab(key));
    tabsEl.appendChild(btn);
  });

  // Add comparison tab
  const compBtn = document.createElement('button');
  compBtn.className = 'tab';
  compBtn.dataset.index = '__comparison__';
  compBtn.innerHTML = '📊 Cross-Index';
  compBtn.addEventListener('click', () => switchTab('__comparison__'));
  tabsEl.appendChild(compBtn);

  // Activate first tab
  switchTab(keys[0]);
}

// ── Tab Switching ───────────────────────────────────────────────────────
function switchTab(key) {
  ACTIVE_TAB = key;

  // Update tab buttons
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.index === key);
  });

  const indexSection = document.getElementById('index-section');
  const compSection = document.getElementById('comparison-section');

  if (key === '__comparison__') {
    indexSection.style.display = 'none';
    compSection.style.display = 'block';
    renderComparison();
  } else {
    indexSection.style.display = 'block';
    compSection.style.display = 'none';
    renderIndex(key);
  }
}

// ── Render Single Index ─────────────────────────────────────────────────
function renderIndex(key) {
  const d = DATA.indices[key];
  const s = d.summary;
  const meta = INDEX_META[key] || { label: key, color: '#818cf8', colorRgb: '129,140,248' };

  // KPIs
  renderKPIs(s);

  // Charts — destroy previous instances
  Object.values(CHARTS).forEach(c => c.destroy());
  CHARTS = {};

  if (s.total_trades === 0 && s.open_trades === 0) {
    document.getElementById('charts-area').innerHTML = `
      <div class="no-trades">
        <div class="no-trades-icon">🔇</div>
        <div class="no-trades-title">No Trades Generated</div>
        <div class="no-trades-desc">The strategy parameters (WVF &gt; ${DATA.parameters.wvf_threshold} & DD ≤ ${DATA.parameters.drawdown_threshold}%) did not trigger any entry signals for ${meta.label}.</div>
      </div>`;
    document.getElementById('trade-table-body').innerHTML = '';
    document.getElementById('trade-count').textContent = '0 trades';
    return;
  }

  // Rebuild chart containers
  document.getElementById('charts-area').innerHTML = `
    <div class="chart-card animate-in">
      <div class="chart-header">
        <div>
          <div class="chart-title"><span class="chart-title-icon">💰</span> Equity Curve</div>
          <div class="chart-subtitle">Portfolio value over time with trade markers</div>
        </div>
      </div>
      <div class="chart-container chart-container-lg"><canvas id="chart-equity"></canvas></div>
    </div>
    <div class="charts-grid charts-grid-2">
      <div class="chart-card animate-in">
        <div class="chart-header">
          <div>
            <div class="chart-title"><span class="chart-title-icon">📉</span> Drawdown</div>
            <div class="chart-subtitle">Underwater equity drawdown</div>
          </div>
        </div>
        <div class="chart-container"><canvas id="chart-drawdown"></canvas></div>
      </div>
      <div class="chart-card animate-in">
        <div class="chart-header">
          <div>
            <div class="chart-title"><span class="chart-title-icon">📊</span> Trade Returns</div>
            <div class="chart-subtitle">Distribution of per-trade returns (%)</div>
          </div>
        </div>
        <div class="chart-container"><canvas id="chart-returns"></canvas></div>
      </div>
    </div>
    <div class="chart-card animate-in">
      <div class="chart-header">
        <div>
          <div class="chart-title"><span class="chart-title-icon">🌡️</span> Williams Vix Fix & Drawdown</div>
          <div class="chart-subtitle">Fear index with entry signal markers</div>
        </div>
      </div>
      <div class="chart-container chart-container-lg"><canvas id="chart-signals"></canvas></div>
    </div>
  `;

  renderEquityChart(d, meta);
  renderDrawdownChart(d, meta);
  renderReturnsChart(d, meta);
  renderSignalChart(d, meta);
  renderTradeTable(d.trades);
}

// ── KPI Cards ───────────────────────────────────────────────────────────
function renderKPIs(s) {
  const kpiGrid = document.getElementById('kpi-grid');
  const isPositiveReturn = s.total_return_pct >= 0;
  const pf = s.profit_factor === 'Inf' ? '∞' : s.profit_factor;

  kpiGrid.innerHTML = `
    <div class="kpi-card animate-in">
      <div class="kpi-label">Final Capital</div>
      <div class="kpi-value ${isPositiveReturn ? 'positive' : 'negative'}">$${formatNum(s.final_capital)}</div>
      <div class="kpi-sub">from $${formatNum(s.initial_capital)}</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Total Return</div>
      <div class="kpi-value ${isPositiveReturn ? 'positive' : 'negative'}">${s.total_return_pct >= 0 ? '+' : ''}${s.total_return_pct}%</div>
      <div class="kpi-sub">${s.total_trades} closed trades</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Win Rate</div>
      <div class="kpi-value ${s.win_rate >= 60 ? 'positive' : s.win_rate >= 40 ? 'neutral' : 'negative'}">${s.win_rate}%</div>
      <div class="kpi-sub">${s.winners}W / ${s.losers}L</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Profit Factor</div>
      <div class="kpi-value accent">${pf}</div>
      <div class="kpi-sub">$${formatNum(s.gross_profit)} / $${formatNum(s.gross_loss || 0)}</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Max Drawdown</div>
      <div class="kpi-value negative">${s.max_drawdown_pct}%</div>
      <div class="kpi-sub">equity peak to trough</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Sharpe Ratio</div>
      <div class="kpi-value ${s.sharpe_ratio >= 1 ? 'positive' : 'neutral'}">${s.sharpe_ratio}</div>
      <div class="kpi-sub">annualized</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Avg Holding</div>
      <div class="kpi-value neutral">${s.avg_holding_days}d</div>
      <div class="kpi-sub">best: ${s.best_trade_pct}% / worst: ${s.worst_trade_pct}%</div>
    </div>
    <div class="kpi-card animate-in">
      <div class="kpi-label">Open Trades</div>
      <div class="kpi-value ${s.open_trades > 0 ? 'accent' : 'neutral'}">${s.open_trades}</div>
      <div class="kpi-sub">max consec W/L: ${s.max_consecutive_wins}/${s.max_consecutive_losses}</div>
    </div>
  `;
}

// ── Equity Curve Chart ──────────────────────────────────────────────────
function renderEquityChart(d, meta) {
  const ctx = document.getElementById('chart-equity').getContext('2d');
  const eq = d.equity_curve;

  // Thin out data if too large (keep every Nth point for rendering speed)
  const step = Math.max(1, Math.floor(eq.dates.length / 600));
  const dates = eq.dates.filter((_, i) => i % step === 0);
  const values = eq.values.filter((_, i) => i % step === 0);

  // Identify entry/exit points
  const entryPoints = [];
  const exitPoints = [];
  d.trades.forEach(t => {
    const ei = dates.indexOf(t.entry_date);
    if (ei >= 0) entryPoints.push({ x: dates[ei], y: values[ei] });
    if (t.exit_date !== 'OPEN') {
      const xi = dates.indexOf(t.exit_date);
      if (xi >= 0) exitPoints.push({ x: dates[xi], y: values[xi] });
    }
  });

  const gradient = ctx.createLinearGradient(0, 0, 0, 400);
  gradient.addColorStop(0, `rgba(${meta.colorRgb}, 0.25)`);
  gradient.addColorStop(1, `rgba(${meta.colorRgb}, 0.01)`);

  CHARTS.equity = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [
        {
          label: 'Portfolio Value',
          data: values,
          borderColor: meta.color,
          backgroundColor: gradient,
          borderWidth: 2,
          fill: true,
          pointRadius: 0,
          pointHitRadius: 8,
          tension: 0.3,
        },
        {
          label: 'Entry',
          data: entryPoints,
          type: 'scatter',
          pointRadius: 7,
          pointStyle: 'triangle',
          pointBackgroundColor: '#34d399',
          pointBorderColor: '#059669',
          pointBorderWidth: 2,
          showLine: false,
        },
        {
          label: 'Exit',
          data: exitPoints,
          type: 'scatter',
          pointRadius: 7,
          pointStyle: 'rectRot',
          pointBackgroundColor: '#f87171',
          pointBorderColor: '#dc2626',
          pointBorderWidth: 2,
          showLine: false,
        }
      ]
    },
    options: {
      ...defaultChartOptions(),
      scales: {
        x: { ...defaultXScale(), },
        y: {
          ...defaultYScale(),
          ticks: {
            ...defaultYScale().ticks,
            callback: v => '$' + formatNum(v),
          }
        }
      },
      plugins: {
        ...defaultPlugins(),
        tooltip: {
          ...defaultTooltip(),
          callbacks: {
            label: ctx => {
              if (ctx.dataset.label === 'Entry') return `▲ Entry: $${formatNum(ctx.parsed.y)}`;
              if (ctx.dataset.label === 'Exit') return `▼ Exit: $${formatNum(ctx.parsed.y)}`;
              return `Portfolio: $${formatNum(ctx.parsed.y)}`;
            }
          }
        }
      }
    }
  });
}

// ── Drawdown Chart ──────────────────────────────────────────────────────
function renderDrawdownChart(d, meta) {
  const ctx = document.getElementById('chart-drawdown').getContext('2d');
  const dd = d.drawdown_series;

  const step = Math.max(1, Math.floor(dd.dates.length / 400));
  const dates = dd.dates.filter((_, i) => i % step === 0);
  const values = dd.values.filter((_, i) => i % step === 0);

  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(248, 113, 113, 0.02)');
  gradient.addColorStop(1, 'rgba(248, 113, 113, 0.25)');

  CHARTS.drawdown = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [{
        label: 'Drawdown %',
        data: values,
        borderColor: '#f87171',
        backgroundColor: gradient,
        borderWidth: 1.5,
        fill: true,
        pointRadius: 0,
        tension: 0.3,
      }]
    },
    options: {
      ...defaultChartOptions(),
      scales: {
        x: defaultXScale(),
        y: {
          ...defaultYScale(),
          ticks: {
            ...defaultYScale().ticks,
            callback: v => v + '%',
          }
        }
      },
      plugins: {
        ...defaultPlugins(),
        tooltip: {
          ...defaultTooltip(),
          callbacks: { label: ctx => `DD: ${ctx.parsed.y.toFixed(2)}%` }
        }
      }
    }
  });
}

// ── Returns Distribution ────────────────────────────────────────────────
function renderReturnsChart(d, meta) {
  const ctx = document.getElementById('chart-returns').getContext('2d');
  const closedTrades = d.trades.filter(t => t.exit_date !== 'OPEN');

  if (closedTrades.length === 0) return;

  const returns = closedTrades.map(t => t.return_pct);
  const labels = closedTrades.map((t, i) => `Trade ${i + 1}`);
  const colors = returns.map(r => r >= 0 ? 'rgba(52, 211, 153, 0.8)' : 'rgba(248, 113, 113, 0.8)');
  const borders = returns.map(r => r >= 0 ? '#059669' : '#dc2626');

  CHARTS.returns = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Return %',
        data: returns,
        backgroundColor: colors,
        borderColor: borders,
        borderWidth: 1,
        borderRadius: 4,
      }]
    },
    options: {
      ...defaultChartOptions(),
      scales: {
        x: {
          ...defaultXScale(),
          grid: { display: false },
        },
        y: {
          ...defaultYScale(),
          ticks: {
            ...defaultYScale().ticks,
            callback: v => v + '%',
          }
        }
      },
      plugins: {
        ...defaultPlugins(),
        tooltip: {
          ...defaultTooltip(),
          callbacks: {
            label: ctx => {
              const t = closedTrades[ctx.dataIndex];
              return [
                `Return: ${t.return_pct >= 0 ? '+' : ''}${t.return_pct}%`,
                `PnL: $${formatNum(t.pnl)}`,
                `${t.entry_date} → ${t.exit_date}`,
                `Hold: ${t.holding_days}d`,
              ];
            }
          }
        }
      }
    }
  });
}

// ── Signal Overlay Chart ────────────────────────────────────────────────
function renderSignalChart(d, meta) {
  const ctx = document.getElementById('chart-signals').getContext('2d');
  const pd = d.price_data;

  const step = Math.max(1, Math.floor(pd.length / 600));
  const sampled = pd.filter((_, i) => i % step === 0);

  const dates = sampled.map(p => p.date);
  const wvf = sampled.map(p => p.wvf);
  const dd = sampled.map(p => p.dd);

  // Entry signal markers
  const entrySignals = sampled
    .filter(p => p.entry_signal)
    .map(p => ({ x: p.date, y: p.wvf }));

  CHARTS.signals = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [
        {
          label: 'Williams Vix Fix',
          data: wvf,
          borderColor: '#fbbf24',
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.3,
          yAxisID: 'y',
        },
        {
          label: 'Drawdown %',
          data: dd,
          borderColor: '#f87171',
          borderWidth: 1.2,
          pointRadius: 0,
          tension: 0.3,
          borderDash: [4, 4],
          yAxisID: 'y1',
        },
        {
          label: 'Entry Signal',
          data: entrySignals,
          type: 'scatter',
          pointRadius: 8,
          pointStyle: 'star',
          pointBackgroundColor: '#34d399',
          pointBorderColor: '#fff',
          pointBorderWidth: 1,
          yAxisID: 'y',
        }
      ]
    },
    options: {
      ...defaultChartOptions(),
      scales: {
        x: defaultXScale(),
        y: {
          position: 'left',
          ...defaultYScale(),
          title: {
            display: true,
            text: 'WVF',
            color: '#fbbf24',
            font: { size: 11, weight: '600' },
          }
        },
        y1: {
          position: 'right',
          ...defaultYScale(),
          grid: { display: false },
          title: {
            display: true,
            text: 'Drawdown %',
            color: '#f87171',
            font: { size: 11, weight: '600' },
          },
          ticks: {
            ...defaultYScale().ticks,
            callback: v => v + '%',
          }
        }
      },
      plugins: {
        ...defaultPlugins(),
        annotation: {
          annotations: {
            wvfLine: {
              type: 'line',
              yMin: DATA.parameters.wvf_threshold,
              yMax: DATA.parameters.wvf_threshold,
              borderColor: 'rgba(251, 191, 36, 0.4)',
              borderWidth: 1,
              borderDash: [6, 4],
              label: {
                display: true,
                content: `WVF = ${DATA.parameters.wvf_threshold}`,
                position: 'start',
                backgroundColor: 'rgba(251, 191, 36, 0.2)',
                color: '#fbbf24',
                font: { size: 10 },
              }
            }
          }
        },
        tooltip: {
          ...defaultTooltip(),
          callbacks: {
            label: ctx => {
              if (ctx.dataset.label === 'Entry Signal') return '★ ENTRY SIGNAL';
              if (ctx.dataset.label === 'Drawdown %') return `DD: ${ctx.parsed.y?.toFixed(2)}%`;
              return `WVF: ${ctx.parsed.y?.toFixed(2)}`;
            }
          }
        }
      }
    }
  });
}

// ── Trade Table ─────────────────────────────────────────────────────────
function renderTradeTable(trades) {
  const tbody = document.getElementById('trade-table-body');
  document.getElementById('trade-count').textContent = `${trades.length} trade${trades.length !== 1 ? 's' : ''}`;

  tbody.innerHTML = trades.map((t, i) => {
    const isOpen = t.exit_date === 'OPEN';
    const pnlClass = t.pnl >= 0 ? 'positive' : 'negative';
    const retClass = t.return_pct >= 0 ? 'positive' : 'negative';

    return `<tr>
      <td class="date">${i + 1}</td>
      <td class="date">${t.entry_date}</td>
      <td class="${isOpen ? 'status-open' : 'date'}">${t.exit_date}</td>
      <td>${t.entry_price.toLocaleString()}</td>
      <td>${isOpen ? t.exit_price.toLocaleString() + '*' : t.exit_price.toLocaleString()}</td>
      <td class="${pnlClass}">${t.pnl >= 0 ? '+' : ''}$${formatNum(t.pnl)}</td>
      <td class="${retClass}">${t.return_pct >= 0 ? '+' : ''}${t.return_pct}%</td>
      <td>${t.holding_days}d</td>
      <td>${t.scale_factor}</td>
    </tr>`;
  }).join('');
}

// ── Cross-Index Comparison ──────────────────────────────────────────────
function renderComparison() {
  const grid = document.getElementById('comparison-grid');
  const keys = Object.keys(DATA.indices);

  // Comparison cards
  grid.innerHTML = keys.map(key => {
    const s = DATA.indices[key].summary;
    const meta = INDEX_META[key] || { label: key, flag: '📊', color: '#818cf8' };
    const isPos = s.total_return_pct >= 0;
    const pf = s.profit_factor === 'Inf' ? '∞' : s.profit_factor;

    return `
      <div class="comparison-card" style="border-top: 3px solid ${meta.color}">
        <div class="comparison-card-header">
          <span class="comparison-index-name">${meta.flag} ${meta.label}</span>
          <span class="comparison-return ${isPos ? 'positive' : 'negative'}">${isPos ? '+' : ''}${s.total_return_pct}%</span>
        </div>
        <div class="comparison-stats">
          <div class="comparison-stat">
            <span class="comparison-stat-label">Final Capital</span>
            <span class="comparison-stat-value">$${formatNum(s.final_capital)}</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Win Rate</span>
            <span class="comparison-stat-value">${s.win_rate}%</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Trades</span>
            <span class="comparison-stat-value">${s.total_trades}${s.open_trades ? ' (+' + s.open_trades + ')' : ''}</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Max DD</span>
            <span class="comparison-stat-value" style="color:var(--red)">${s.max_drawdown_pct}%</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Sharpe</span>
            <span class="comparison-stat-value">${s.sharpe_ratio}</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Profit Factor</span>
            <span class="comparison-stat-value">${pf}</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Avg Holding</span>
            <span class="comparison-stat-value">${s.avg_holding_days}d</span>
          </div>
          <div class="comparison-stat">
            <span class="comparison-stat-label">Best Trade</span>
            <span class="comparison-stat-value" style="color:var(--green)">+${s.best_trade_pct}%</span>
          </div>
        </div>
      </div>`;
  }).join('');

  // Overlaid equity curves
  Object.values(CHARTS).forEach(c => c.destroy());
  CHARTS = {};

  const compChartsArea = document.getElementById('comparison-charts');
  compChartsArea.innerHTML = `
    <div class="chart-card animate-in">
      <div class="chart-header">
        <div>
          <div class="chart-title"><span class="chart-title-icon">📈</span> Overlaid Equity Curves</div>
          <div class="chart-subtitle">All indices normalized to $100K starting capital</div>
        </div>
      </div>
      <div class="chart-container chart-container-lg"><canvas id="chart-comp-equity"></canvas></div>
    </div>
  `;

  const ctx = document.getElementById('chart-comp-equity').getContext('2d');
  const datasets = keys.map(key => {
    const eq = DATA.indices[key].equity_curve;
    const meta = INDEX_META[key] || { label: key, color: '#818cf8', colorRgb: '129,140,248' };
    const step = Math.max(1, Math.floor(eq.dates.length / 500));
    return {
      label: meta.label,
      data: eq.dates.filter((_, i) => i % step === 0).map((date, i) => ({
        x: date,
        y: eq.values.filter((_, j) => j % step === 0)[i],
      })),
      borderColor: meta.color,
      borderWidth: 2,
      pointRadius: 0,
      tension: 0.3,
      fill: false,
    };
  });

  // Union all dates for x-axis
  const allDates = [...new Set(keys.flatMap(k => {
    const eq = DATA.indices[k].equity_curve;
    const step = Math.max(1, Math.floor(eq.dates.length / 500));
    return eq.dates.filter((_, i) => i % step === 0);
  }))].sort();

  CHARTS.compEquity = new Chart(ctx, {
    type: 'line',
    data: { labels: allDates, datasets },
    options: {
      ...defaultChartOptions(),
      scales: {
        x: defaultXScale(),
        y: {
          ...defaultYScale(),
          ticks: {
            ...defaultYScale().ticks,
            callback: v => '$' + formatNum(v),
          }
        }
      },
      plugins: {
        ...defaultPlugins(),
        tooltip: {
          ...defaultTooltip(),
          mode: 'index',
          callbacks: {
            label: ctx => `${ctx.dataset.label}: $${formatNum(ctx.parsed.y)}`,
          }
        }
      }
    }
  });
}

// ── Chart Defaults ──────────────────────────────────────────────────────
function defaultChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'nearest',
      intersect: false,
    },
    animation: {
      duration: 600,
      easing: 'easeOutQuart',
    },
  };
}

function defaultXScale() {
  return {
    grid: {
      color: 'rgba(255,255,255,0.03)',
      drawBorder: false,
    },
    ticks: {
      color: '#64748b',
      font: { size: 10, family: "'Inter', sans-serif" },
      maxTicksLimit: 12,
      maxRotation: 0,
    },
    border: { display: false },
  };
}

function defaultYScale() {
  return {
    grid: {
      color: 'rgba(255,255,255,0.04)',
      drawBorder: false,
    },
    ticks: {
      color: '#64748b',
      font: { size: 10, family: "'JetBrains Mono', monospace" },
      maxTicksLimit: 8,
    },
    border: { display: false },
  };
}

function defaultPlugins() {
  return {
    legend: {
      display: true,
      position: 'top',
      align: 'end',
      labels: {
        color: '#94a3b8',
        font: { size: 11, family: "'Inter', sans-serif" },
        boxWidth: 12,
        boxHeight: 12,
        padding: 16,
        usePointStyle: true,
      }
    }
  };
}

function defaultTooltip() {
  return {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    titleColor: '#f1f5f9',
    bodyColor: '#94a3b8',
    borderColor: 'rgba(99, 102, 241, 0.3)',
    borderWidth: 1,
    padding: 12,
    cornerRadius: 8,
    titleFont: { size: 12, weight: '600', family: "'Inter', sans-serif" },
    bodyFont: { size: 11, family: "'JetBrains Mono', monospace" },
    displayColors: true,
    boxPadding: 4,
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────
function formatNum(n) {
  if (n === undefined || n === null) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
