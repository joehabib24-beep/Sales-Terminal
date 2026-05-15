/* =========================================================================
   FORECAST SNAPSHOT HISTORY — replay last 8 weeks of forecast calls
   - For each week: what was Closed / Commit / Best / Pipe called?
   - Movements between snapshots: deals that moved IN, OUT, slipped, advanced
   - Rep-level call history
   ========================================================================= */

const { useState: useStateF, useMemo: useMemoF, useEffect: useEffectF } = React;

const SNAP_WEEKS = 8;

function SnapshotPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [snapIdx, setSnapIdx] = useStateF(SNAP_WEEKS - 1); // current = newest
  const [view, setView] = useStateF("rollup"); // rollup | rep | movements

  // Synthesize per-week forecast snapshots
  const snapshots = useMemoF(() => {
    const target = 13_500_000;
    const closedActual = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) * 0.18;
    const commitActual = window.RD.DEALS.filter(d => d.forecast === "Commit" && !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0) * 0.32;
    const bestActual = window.RD.DEALS.filter(d => d.forecast === "Best Case" && !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0) * 0.18;
    const pipeActual = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0);

    let seed = 7;
    const r = () => { seed = (seed*9301+49297)%233280; return seed/233280; };

    const out = [];
    // Newest snapshot at index SNAP_WEEKS-1 — "live"
    // Earlier snapshots: walk back, with synth noise
    for (let i = SNAP_WEEKS - 1; i >= 0; i--) {
      const wk = SNAP_WEEKS - 1 - i; // 0=current, 7=oldest
      const decay = wk / SNAP_WEEKS;
      const closed = closedActual * (1 - decay * 0.5) * (0.96 + r()*0.08);
      const commit = commitActual * (1 - decay * 0.2) * (0.92 + r()*0.16);
      const best   = bestActual   * (0.95 + r()*0.18);
      const pipe   = pipeActual   * (0.85 + r()*0.18);
      out.unshift({
        wkIdx: i,
        weeksAgo: wk,
        closed, commit, best, pipe, target,
        callable: closed + commit,
        upside: closed + commit + best,
        cov: pipe/target
      });
    }
    return out;
  }, []);

  // synthetic deal-level movements between snapshot N and N-1
  const movements = useMemoF(() => {
    // For each pair of adjacent snapshots, generate "what moved"
    let seed = 11;
    const r = () => { seed = (seed*9301+49297)%233280; return seed/233280; };
    const out = [];
    for (let i = 1; i < SNAP_WEEKS; i++) {
      const moves = [];
      const N = 4 + Math.floor(r()*4);
      const sample = [...window.RD.DEALS].sort(() => r() - 0.5).slice(0, N);
      sample.forEach(d => {
        const dice = r();
        let move;
        if (dice < 0.25) move = { kind: "in",    from: "Pipeline",  to: "Commit",     reason: "Stage advance · " + d.stage };
        else if (dice < 0.5) move = { kind: "out",   from: "Commit",    to: "Best Case",  reason: "Risk flagged · " + (d.riskFactors[0]||"signal silence") };
        else if (dice < 0.65) move = { kind: "slip",  from: "Commit",    to: "Pipeline",   reason: "Push to next Q" };
        else if (dice < 0.8) move = { kind: "pull",  from: "Best Case", to: "Commit",     reason: "Verbal received" };
        else if (dice < 0.92) move = { kind: "won",   from: "Commit",    to: "Closed Won", reason: "Closed Won" };
        else move = { kind: "lost",  from: "Commit",    to: "Closed Lost", reason: "Lost to " + (d.competitor || "no decision") };
        moves.push({ deal: d, ...move });
      });
      out.push({ fromIdx: i-1, toIdx: i, moves });
    }
    return out;
  }, []);

  // Per-rep call history (last 4 weeks)
  const repHistory = useMemoF(() => {
    const reps = window.RD.REPS.slice(0, 10);
    return reps.map(rep => {
      let seed = rep.id.length + rep.quotaQ/1000;
      const r = () => { seed = (seed*9301+49297)%233280; return seed/233280; };
      const calls = Array.from({length: 4}, () => Math.round(rep.quotaQ * (0.5 + r()*0.6) / 1000) * 1000);
      const actual = rep.closedQ;
      return { rep, calls, actual, accuracy: actual / Math.max(1, calls[calls.length-1]) };
    });
  }, []);

  const cur = snapshots[snapIdx];
  const prev = snapIdx > 0 ? snapshots[snapIdx-1] : null;
  const next = snapIdx < SNAP_WEEKS - 1 ? snapshots[snapIdx+1] : null;

  const weekLabel = (s) => {
    if (s.weeksAgo === 0) return "THIS WEEK · LIVE";
    if (s.weeksAgo === 1) return "1W AGO";
    return s.weeksAgo + "W AGO";
  };

  // accuracy comparison: oldest call vs current
  const oldestCalled = snapshots[0].callable;
  const currentCallable = snapshots[snapshots.length-1].callable;
  const driftPct = (currentCallable - oldestCalled) / oldestCalled;

  // Movements visible for current snapshot
  const visibleMoves = movements[Math.max(0, snapIdx - 1)] || { moves: [] };

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
        <div className="kpi-cell">
          <div className="k">Snapshot</div>
          <div className="v amber">{weekLabel(cur)}</div>
          <div className="d dim">{cur.weeksAgo === 0 ? "Q live" : "frozen"}</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>
          <div className="k">Closed <span className="kpi-drill-chev">↗</span></div>
          <div className="v up">{window.RD.fmtMoneyShort(cur.closed)}</div>
          {prev && <div className={"d mono-num " + (cur.closed > prev.closed ? "up" : "dn")}>
            {cur.closed > prev.closed ? "▲ +" : "▼ −"}{window.RD.fmtMoneyShort(Math.abs(cur.closed - prev.closed))}
          </div>}
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}>
          <div className="k">Commit <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{window.RD.fmtMoneyShort(cur.commit)}</div>
          {prev && <div className={"d mono-num " + (cur.commit > prev.commit ? "up" : "dn")}>
            {cur.commit > prev.commit ? "▲ +" : "▼ −"}{window.RD.fmtMoneyShort(Math.abs(cur.commit - prev.commit))}
          </div>}
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"bestCase"})}>
          <div className="k">Best Case <span className="kpi-drill-chev">↗</span></div>
          <div className="v fl">{window.RD.fmtMoneyShort(cur.best)}</div>
          {prev && <div className={"d mono-num " + (cur.best > prev.best ? "up" : "dn")}>
            {cur.best > prev.best ? "▲ +" : "▼ −"}{window.RD.fmtMoneyShort(Math.abs(cur.best - prev.best))}
          </div>}
        </div>
        <div className="kpi-cell">
          <div className="k">Callable</div>
          <div className="v">{window.RD.fmtMoneyShort(cur.callable)}</div>
          <div className="d dim">{Math.round(cur.callable/cur.target*100)}% of target</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Pipe Cov</div>
          <div className="v">{cur.cov.toFixed(1)}×</div>
          <div className="d dim">target 3×</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Call Drift · 8W</div>
          <div className={"v " + (Math.abs(driftPct) < 0.05 ? "up" : driftPct < 0 ? "dn" : "fl")}>
            {driftPct > 0 ? "+" : ""}{Math.round(driftPct*100)}%
          </div>
          <div className="d dim">callable today vs 8w ago</div>
        </div>
      </div>

      <Tape label="F-SNAP TAPE"/>

      {/* Snapshot rail */}
      <div className="snap-rail">
        <div className="snap-rail-l">
          <span className="amber" style={{fontWeight:800, letterSpacing:".14em", fontSize:11}}>SNAPSHOTS · 8W</span>
          <span className="dim" style={{fontSize:10, marginLeft:6}}>← arrow keys</span>
        </div>
        {snapshots.map((s, i) => (
          <div key={i} className={"snap-tile" + (i === snapIdx ? " on" : "") + (i === SNAP_WEEKS - 1 ? " live" : "")}
               onClick={() => setSnapIdx(i)}>
            <div className="snap-tile-h">{i === SNAP_WEEKS - 1 ? "LIVE" : (SNAP_WEEKS - 1 - i) + "W"}</div>
            <div className="snap-tile-callable mono-num">{window.RD.fmtMoneyShort(s.callable)}</div>
            <div className="snap-tile-vs-target" style={{height: 4, background: "var(--hair)", marginTop: 4}}>
              <div style={{height:"100%", background: s.callable >= s.target ? "var(--green)" : "var(--yellow)", width: Math.min(100, s.callable/s.target*100) + "%"}}></div>
            </div>
            <div className="snap-tile-pct">{Math.round(s.callable/s.target*100)}%</div>
          </div>
        ))}
      </div>

      {/* View tabs */}
      <div className="chip-row">
        <Chip on={view==="rollup"} onClick={() => setView("rollup")}>ROLLUP</Chip>
        <Chip on={view==="movements"} onClick={() => setView("movements")}>WEEK-OVER-WEEK</Chip>
        <Chip on={view==="rep"} onClick={() => setView("rep")}>REP CALL HISTORY</Chip>
        <span style={{flex:1}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({
            _label: "Forecast snapshot · " + weekLabel(cur),
            current: { closed: cur.closed, commit: cur.commit, best: cur.best, pipe: cur.pipe, callable: cur.callable, target: cur.target },
            "8w_ago": snapshots[0],
            drift_pct: Math.round(driftPct*100),
            movements_this_week: visibleMoves.moves.slice(0, 6).map(m => ({deal: m.deal.account, kind: m.kind, reason: m.reason}))
          });
          setAI(true);
        }}>ASK CLAUDE ↗</span>
      </div>

      {view === "rollup" && (
        <div className="dash-grid" style={{gridTemplateColumns:"1.4fr 1fr", padding:"8px 8px 0"}}>
          {/* Trend chart over 8 weeks */}
          <div className="dash-card">
            <div className="dash-card-h"><span>FORECAST CALL TREND · 8W</span><span className="dim">callable / best / target</span></div>
            <SnapshotTrendChart snapshots={snapshots} currentIdx={snapIdx}/>
          </div>

          {/* Composition pie/bar for the snapshot */}
          <div className="dash-card">
            <div className="dash-card-h"><span>COMPOSITION · {weekLabel(cur)}</span></div>
            <SnapComposition s={cur}/>
            <div style={{marginTop:14, paddingTop:10, borderTop:"1px solid var(--hair)", fontSize:11, color:"var(--muted)"}}>
              vs 8W ago:
              <span style={{marginLeft:6}}>
                callable <b className={"mono-num " + (cur.callable > snapshots[0].callable ? "up" : "dn")}>
                  {cur.callable > snapshots[0].callable ? "+" : "−"}{window.RD.fmtMoneyShort(Math.abs(cur.callable - snapshots[0].callable))}
                </b>
              </span>
              <span style={{marginLeft:6}}>·</span>
              <span style={{marginLeft:6}}>
                cov <b className="mono-num">{cur.cov.toFixed(1)}×</b> vs <b className="mono-num dim">{snapshots[0].cov.toFixed(1)}×</b>
              </span>
            </div>
          </div>
          {/* Span across full width — 3-week comparison */}
          <div className="dash-card" style={{gridColumn:"1 / -1"}}>
            <div className="dash-card-h"><span>3-WEEK COMPARISON · PRIOR → CURRENT → NEXT (projected)</span><span className="dim">change over time</span></div>
            <Snap3WayCompare snapshots={snapshots} snapIdx={snapIdx} weekLabel={weekLabel}/>
          </div>
        </div>
      )}

      {view === "movements" && (
        <div className="dash-grid" style={{gridTemplateColumns:"1fr", padding:"8px 8px 0"}}>
          <div className="dash-card">
            <div className="dash-card-h">
              <span>WEEK-OVER-WEEK · {prev ? "from " + weekLabel(prev) + " to " + weekLabel(cur) : "earliest snapshot"}</span>
              <span className="dim">{visibleMoves.moves.length} moves</span>
            </div>
            {visibleMoves.moves.length === 0 && <div className="dim" style={{padding:14, fontSize:11}}>No movements vs prior snapshot.</div>}
            {visibleMoves.moves.length > 0 && (
              <table className="snap-moves-table">
                <thead><tr>
                  <th>Move</th><th>Account</th><th>Owner</th>
                  <th>From</th><th>→</th><th>To</th>
                  <th style={{textAlign:"right"}}>Amount</th>
                  <th>Reason</th>
                </tr></thead>
                <tbody>
                  {visibleMoves.moves.map((m, i) => (
                    <tr key={i} onClick={() => openPopout({kind:"deal", id:m.deal.id})} style={{cursor:"pointer"}}
                        className={(m.kind === "slip" || m.kind === "lost" || m.kind === "out") ? "problem-row" : ""}>
                      <td><span className={"snap-move-tag snap-move-" + m.kind}>{m.kind.toUpperCase()}</span></td>
                      <td><b>{m.deal.account}</b></td>
                      <td className="dim">{m.deal.owner}</td>
                      <td className="dim">{m.from}</td>
                      <td className="amber">→</td>
                      <td><b>{m.to}</b></td>
                      <td className="num">{window.RD.fmtMoney(m.deal.amount)}</td>
                      <td className="muted" style={{fontSize:10.5, maxWidth:300, whiteSpace:"normal"}}>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {view === "rep" && (
        <div className="zone" style={{marginTop:8}}>
          <div className="zone-h"><span>REP CALL HISTORY · LAST 4 WEEKS · vs ACTUAL</span><span className="dim">click to drill rep</span></div>
          <table className="snap-reps-table">
            <thead><tr>
              <th>Rep</th>
              <th>4W ago</th><th>3W ago</th><th>2W ago</th><th>Last wk</th>
              <th style={{textAlign:"right"}}>Closed</th>
              <th>Sandbagger?</th>
              <th>Accuracy</th>
            </tr></thead>
            <tbody>
              {repHistory.map(({rep, calls, actual, accuracy}) => {
                const variance = (calls[calls.length-1] - actual) / Math.max(1, actual);
                const sandbagger = variance < -0.15;
                const overcaller = variance > 0.25;
                return (
                  <tr key={rep.id} onClick={() => openPopout({kind:"rep", id:rep.id})} style={{cursor:"pointer"}}>
                    <td><b>{rep.name}</b> <span className="dim">{rep.pod}</span></td>
                    {calls.map((c, i) => (
                      <td key={i} className="num mono-num">{window.RD.fmtMoneyShort(c)}</td>
                    ))}
                    <td className="num up">{window.RD.fmtMoneyShort(actual)}</td>
                    <td>
                      {sandbagger ? <span className="tag b">SANDBAG</span>
                       : overcaller ? <span className="tag w">OVERCALL</span>
                       : <span className="tag n">ON</span>}
                    </td>
                    <td className={"mono-num " + (Math.abs(variance) < 0.15 ? "up" : "dn")}>
                      {Math.round(accuracy*100)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ---- Trend chart for snapshots ------------------------------------------
function SnapshotTrendChart({ snapshots, currentIdx }) {
  const w = 600, h = 220;
  const pad = { l: 50, r: 14, t: 14, b: 26 };
  const allVals = snapshots.flatMap(s => [s.callable, s.upside, s.target]);
  const maxV = Math.max(...allVals) * 1.08;
  const xOf = (i) => pad.l + (i / (snapshots.length-1)) * (w - pad.l - pad.r);
  const yOf = (v) => pad.t + (1 - v/maxV) * (h - pad.t - pad.b);

  const targetLine = snapshots[0].target;
  const callPts = snapshots.map((s, i) => xOf(i) + "," + yOf(s.callable)).join(" ");
  const upsidePts = snapshots.map((s, i) => xOf(i) + "," + yOf(s.upside)).join(" ");

  return (
    <svg viewBox={"0 0 " + w + " " + h} style={{width:"100%", maxHeight:260, display:"block"}}>
      {/* gridlines */}
      {[0,1,2,3,4].map(i => {
        const y = pad.t + (i/4) * (h - pad.t - pad.b);
        return <line key={i} x1={pad.l} x2={w-pad.r} y1={y} y2={y} stroke="var(--hair)" strokeDasharray="2 4"/>;
      })}
      {/* y labels */}
      {[0,1,2,3,4].map(i => {
        const v = maxV * (1 - i/4);
        const y = pad.t + (i/4) * (h - pad.t - pad.b);
        return <text key={i} x={pad.l - 6} y={y+3} fontSize="9" fill="var(--dim)" textAnchor="end" fontFamily="JetBrains Mono">{window.RD.fmtMoneyShort(v)}</text>;
      })}
      {/* target line */}
      <line x1={pad.l} x2={w-pad.r} y1={yOf(targetLine)} y2={yOf(targetLine)} stroke="var(--text)" strokeDasharray="4 3" opacity=".55"/>
      <text x={w-pad.r} y={yOf(targetLine)-4} fontSize="9" fill="var(--text)" textAnchor="end" fontFamily="JetBrains Mono">TGT {window.RD.fmtMoneyShort(targetLine)}</text>
      {/* upside (best+commit+closed) shaded */}
      <polyline points={upsidePts} fill="none" stroke="var(--yellow)" strokeWidth="1.4" opacity="0.85"/>
      {/* callable line */}
      <polyline points={callPts} fill="none" stroke="var(--accent)" strokeWidth="2"/>
      {/* points */}
      {snapshots.map((s, i) => (
        <g key={i}>
          <circle cx={xOf(i)} cy={yOf(s.callable)} r={i === currentIdx ? 4.5 : 2.5} fill={i === currentIdx ? "var(--accent)" : "var(--accent)"} stroke="var(--bg)" strokeWidth={i === currentIdx ? 2 : 0}/>
          <text x={xOf(i)} y={h - pad.b + 14} fontSize="9" fill={i === currentIdx ? "var(--accent)" : "var(--dim)"} textAnchor="middle" fontFamily="JetBrains Mono" fontWeight={i === currentIdx ? 800 : 400}>
            {i === snapshots.length-1 ? "now" : (snapshots.length-1-i) + "w"}
          </text>
        </g>
      ))}
      {/* legend */}
      <g transform={"translate(" + pad.l + "," + (pad.t - 2) + ")"}>
        <rect x={0} y={0} width={10} height={10} fill="var(--accent)"/>
        <text x={14} y={9} fontSize="9" fill="var(--text)" fontFamily="JetBrains Mono">callable</text>
        <rect x={86} y={0} width={10} height={10} fill="var(--yellow)" opacity=".85"/>
        <text x={100} y={9} fontSize="9" fill="var(--text)" fontFamily="JetBrains Mono">upside (+best)</text>
      </g>
    </svg>
  );
}

// ---- Snapshot composition bar ------------------------------------------
function SnapComposition({ s }) {
  const total = s.upside;
  const segs = [
    { label:"Closed",     v:s.closed, c:"var(--green)" },
    { label:"Commit",     v:s.commit, c:"var(--accent)" },
    { label:"Best Case",  v:s.best,   c:"var(--yellow)" }
  ];
  return (
    <div className="snap-comp">
      <div className="snap-comp-bar">
        {segs.map(seg => (
          <div key={seg.label} className="snap-comp-seg" style={{width: (seg.v/total*100) + "%", background: seg.c}}>
            <span className="snap-comp-seg-l">{seg.label}</span>
            <span className="snap-comp-seg-v mono-num">{window.RD.fmtMoneyShort(seg.v)}</span>
          </div>
        ))}
      </div>
      <div className="snap-comp-tgt">
        <span className="dim">target</span>
        <div className="snap-comp-tgt-line" style={{left: Math.min(100, s.target/total*100) + "%"}}></div>
        <span className="amber mono-num">{window.RD.fmtMoneyShort(s.target)}</span>
      </div>
      <div className="snap-comp-rows">
        <div className="snap-comp-row"><span>Closed</span><b className="mono-num up">{window.RD.fmtMoneyShort(s.closed)}</b></div>
        <div className="snap-comp-row"><span>+ Commit</span><b className="mono-num">{window.RD.fmtMoneyShort(s.commit)}</b></div>
        <div className="snap-comp-row"><span>= Callable</span><b className="mono-num">{window.RD.fmtMoneyShort(s.callable)}</b></div>
        <div className="snap-comp-row"><span>+ Best Case</span><b className="mono-num fl">{window.RD.fmtMoneyShort(s.best)}</b></div>
        <div className="snap-comp-row"><span>= Upside</span><b className="mono-num">{window.RD.fmtMoneyShort(s.upside)}</b></div>
        <div className="snap-comp-row" style={{borderTop:"1px solid var(--hair)", marginTop:4, paddingTop:6}}>
          <span>vs Target</span>
          <b className={"mono-num " + (s.callable >= s.target ? "up" : "dn")}>
            {s.callable >= s.target ? "+" : "−"}{window.RD.fmtMoneyShort(Math.abs(s.callable - s.target))}
          </b>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { SnapshotPage });


// ---- 3-Way Comparison: prior / current / projected next ----------------
function Snap3WayCompare({ snapshots, snapIdx, weekLabel }) {
  const prev = snapIdx > 0 ? snapshots[snapIdx-1] : null;
  const curS = snapshots[snapIdx];
  // Project next: extend trend (delta from prev to cur, applied forward)
  const proj = (() => {
    if (!prev) return { ...curS, projected: true };
    const dC = curS.callable - prev.callable;
    const dB = curS.best - prev.best;
    const dP = curS.pipe - prev.pipe;
    return {
      closed: curS.closed + (curS.closed - (prev.closed || curS.closed)),
      commit: curS.commit + (curS.commit - (prev.commit || curS.commit)) * 0.6,
      best:   Math.max(0, curS.best + dB * 0.5),
      pipe:   Math.max(0, curS.pipe + dP * 0.7),
      callable: curS.callable + dC,
      target: curS.target,
      projected: true
    };
  })();

  const rows = [
    { k:"Closed",   get: (s) => s.closed,   tone:"up" },
    { k:"Commit",   get: (s) => s.commit,   tone:"" },
    { k:"Callable", get: (s) => s.callable, tone:"" },
    { k:"Best Case",get: (s) => s.best,     tone:"fl" },
    { k:"Pipe",     get: (s) => s.pipe,     tone:"dim" },
    { k:"Cov",      get: (s) => (s.pipe/s.target).toFixed(1) + "×", isText: true }
  ];

  const delta = (a, b) => {
    if (!a || !b || typeof a !== "number") return null;
    const d = b - a;
    const tone = Math.abs(d/a) < 0.02 ? "fl" : d > 0 ? "up" : "dn";
    return { d, tone };
  };

  return React.createElement("table", {className:"snap-3way-table"},
    React.createElement("thead", null,
      React.createElement("tr", null,
        React.createElement("th", null, ""),
        React.createElement("th", null, prev ? weekLabel(prev) : "—"),
        React.createElement("th", {className:"snap-3way-arrow"}, "→"),
        React.createElement("th", null, weekLabel(curS) + " (current)"),
        React.createElement("th", {className:"snap-3way-arrow"}, "→"),
        React.createElement("th", null, "next week (projected)"),
        React.createElement("th", null, "Δ (proj − cur)")
      )
    ),
    React.createElement("tbody", null,
      rows.map(r => {
        const prevV = prev ? r.get(prev) : null;
        const curV = r.get(curS);
        const projV = r.get(proj);
        const fmt = (v) => v == null ? "—" : (r.isText ? v : window.RD.fmtMoneyShort(v));
        const dPrev = delta(prevV, curV);
        const dProj = delta(curV, projV);
        return React.createElement("tr", {key: r.k},
          React.createElement("td", {className:"snap-3way-k"}, r.k),
          React.createElement("td", {className:"mono-num " + (r.tone||"")}, fmt(prevV)),
          React.createElement("td", {className: "snap-3way-arrow " + (dPrev ? dPrev.tone : "")},
            dPrev ? (dPrev.d >= 0 ? "▲" : "▼") : "—"
          ),
          React.createElement("td", {className:"mono-num " + (r.tone||""), style:{fontWeight:800}}, fmt(curV)),
          React.createElement("td", {className: "snap-3way-arrow " + (dProj ? dProj.tone : "")},
            dProj ? (dProj.d >= 0 ? "▲" : "▼") : "—"
          ),
          React.createElement("td", {className:"mono-num dim", style:{fontStyle:"italic"}}, fmt(projV)),
          React.createElement("td", {className:"mono-num " + (dProj ? dProj.tone : "")},
            dProj && !r.isText ? (dProj.d >= 0 ? "+" : "−") + window.RD.fmtMoneyShort(Math.abs(dProj.d)) : "—"
          )
        );
      })
    )
  );
}
window.Snap3WayCompare = Snap3WayCompare;
