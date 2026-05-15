/* =========================================================================
   COHORTS — group deals by dimension and compare conversion + velocity
   Concentric rings side-by-side for visual diff.
   ========================================================================= */

const { useState: useStateC, useMemo: useMemoC } = React;

const COHORT_DIMS = [
  { id: "segment",  label: "Segment",  values: ["ENT","MM","SMB"], getKey: d => d.segment },
  { id: "region",   label: "Region",   values: ["NAMER","EMEA","APAC","LATAM"], getKey: d => d.region },
  { id: "vertical", label: "Vertical", values: null, getKey: d => d.vertical },
  { id: "campaign", label: "Campaign Source", values: null, getKey: d => d.campaign },
  { id: "owner",    label: "Pod",      values: null, getKey: d => d.pod }
];

const COHORT_COLORS = ["var(--b1)","var(--b2)","var(--b3)","var(--b4)","var(--b5)","var(--b6)","var(--accent)","var(--green)","var(--yellow)","var(--blue)"];

function CohortsPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [dim, setDim] = useStateC("segment");
  const [metric, setMetric] = useStateC("winRate"); // sort by
  const [viewMode, setViewMode] = useStateC("rings"); // rings | leaderboard

  const dimSpec = COHORT_DIMS.find(d => d.id === dim);

  const cohorts = useMemoC(() => {
    const map = new Map();
    window.RD.DEALS.forEach(d => {
      const k = dimSpec.getKey(d);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(d);
    });
    const arr = [...map.entries()].map(([key, deals]) => {
      const won = deals.filter(d => d.stage === "Closed Won");
      const lost = deals.filter(d => d.stage === "Closed Lost");
      const open = deals.filter(d => !d.stage.startsWith("Closed"));
      const closed = won.length + lost.length;
      const wonAmt = won.reduce((s,d) => s+d.amount, 0);
      const lostAmt = lost.reduce((s,d) => s+d.amount, 0);
      const openAmt = open.reduce((s,d) => s+d.amount, 0);
      const totalAmt = deals.reduce((s,d) => s+d.amount, 0);
      const winRate = closed ? won.length / closed : 0;
      const avgCycle = won.length ? Math.round(won.reduce((s,d) => s+d.ageDays, 0) / won.length) : 0;
      const asp = won.length ? Math.round(wonAmt / won.length) : 0;
      // Stage counts for funnel
      const sCount = (s) => deals.filter(d => d.stage === s).length;
      const stageBreakdown = {
        Discovery: sCount("Discovery"),
        SQL: sCount("SQL"),
        Proposal: sCount("Proposal"),
        Negotiation: sCount("Negotiation"),
        Verbal: sCount("Verbal"),
        Won: won.length,
        Lost: lost.length
      };
      // pcts of total — each ring = % of cohort that reached this stage or beyond
      const total = deals.length || 1;
      const reachedSQL = deals.filter(d => !["Discovery"].includes(d.stage) && d.stage !== "Closed Lost").length;
      const reachedProp = deals.filter(d => ["Proposal","Negotiation","Verbal","Closed Won"].includes(d.stage)).length;
      const reachedNeg = deals.filter(d => ["Negotiation","Verbal","Closed Won"].includes(d.stage)).length;
      const reachedVerb = deals.filter(d => ["Verbal","Closed Won"].includes(d.stage)).length;
      const reachedWon = won.length;
      return {
        key, deals, won, lost, open, closed,
        wonAmt, lostAmt, openAmt, totalAmt,
        winRate, avgCycle, asp,
        stageBreakdown,
        reach: {
          all: 1,
          sql: reachedSQL/total,
          prop: reachedProp/total,
          neg: reachedNeg/total,
          verb: reachedVerb/total,
          won: reachedWon/total
        }
      };
    });
    // Filter empty cohorts
    return arr.filter(c => c.deals.length >= 4);
  }, [dim]);

  const sorted = useMemoC(() => {
    return [...cohorts].sort((a,b) => {
      if (metric === "winRate")    return b.winRate - a.winRate;
      if (metric === "avgCycle")   return a.avgCycle - b.avgCycle;
      if (metric === "wonAmt")     return b.wonAmt - a.wonAmt;
      if (metric === "totalAmt")   return b.totalAmt - a.totalAmt;
      if (metric === "asp")        return b.asp - a.asp;
      if (metric === "count")      return b.deals.length - a.deals.length;
      return 0;
    });
  }, [cohorts, metric]);

  // Top/bottom for highlight
  const best = sorted[0];
  const worst = sorted[sorted.length-1];

  // KPI rollup
  const roll = useMemoC(() => {
    const t = cohorts.reduce((a,c) => ({
      deals:  a.deals + c.deals.length,
      open:   a.open + c.open.length,
      won:    a.won + c.won.length,
      wonAmt: a.wonAmt + c.wonAmt,
      openAmt: a.openAmt + c.openAmt
    }), {deals:0, open:0, won:0, wonAmt:0, openAmt:0});
    const winRates = cohorts.map(c => c.winRate).filter(w => w > 0);
    const bestWR = Math.max(...winRates, 0);
    const spread = bestWR - Math.min(...winRates, 1);
    return { ...t, bestWR, spread };
  }, [cohorts]);

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(6, 1fr)"}}>
        <div className="kpi-cell"><div className="k">Cohorts</div><div className="v">{cohorts.length}</div><div className="d dim">by {dimSpec.label.toLowerCase()}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}><div className="k">Deals <span className="kpi-drill-chev">↗</span></div><div className="v">{roll.deals}</div><div className="d dim">{roll.open} open</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}><div className="k">Open Pipe <span className="kpi-drill-chev">↗</span></div><div className="v">{window.RD.fmtMoneyShort(roll.openAmt)}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}><div className="k">Won $ <span className="kpi-drill-chev">↗</span></div><div className="v up">{window.RD.fmtMoneyShort(roll.wonAmt)}</div></div>
        <div className="kpi-cell"><div className="k">Best Cohort WR</div><div className="v up">{Math.round(roll.bestWR*100)}%</div></div>
        <div className="kpi-cell"><div className="k">WR Spread</div><div className="v fl">{Math.round(roll.spread*100)}pt</div><div className="d dim">best − worst</div></div>
      </div>

      <Tape label="COHORT TAPE"/>

      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>GROUP BY</span>
        {COHORT_DIMS.map(d => (
          <Chip key={d.id} on={dim===d.id} onClick={() => setDim(d.id)}>{d.label.toUpperCase()}</Chip>
        ))}
        <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>SORT</span>
        {[
          ["winRate","WIN RATE"],
          ["avgCycle","CYCLE"],
          ["wonAmt","WON $"],
          ["totalAmt","TOTAL $"],
          ["asp","ASP"],
          ["count","DEALS"]
        ].map(([k, label]) => (
          <Chip key={k} on={metric===k} onClick={() => setMetric(k)}>{label}</Chip>
        ))}
        <span style={{flex:1}}></span>
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>VIEW</span>
        <Chip on={viewMode==="rings"} onClick={() => setViewMode("rings")}>RINGS</Chip>
        <Chip on={viewMode==="leaderboard"} onClick={() => setViewMode("leaderboard")}>LEADERBOARD</Chip>
        <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({ _label: "Cohort comparison · " + dimSpec.label,
            cohorts: sorted.slice(0, 6).map(c => ({
              key: c.key, deals: c.deals.length, winRate: +(c.winRate*100).toFixed(1),
              avgCycle: c.avgCycle, asp: c.asp, wonAmt: c.wonAmt, openAmt: c.openAmt
            }))});
          setAI(true);
        }}>ASK CLAUDE TO EXPLAIN</span>
      </div>

      {viewMode === "rings" && (
      <div className="cohort-grid">
        {sorted.map((c, i) => {
          const color = COHORT_COLORS[i % COHORT_COLORS.length];
          const isBest = c === best && sorted.length > 1;
          const isWorst = c === worst && sorted.length > 1;
          return (
            <div key={c.key} className={"cohort-card" + (isBest ? " cohort-best" : "") + (isWorst ? " cohort-worst" : "")}>
              <div className="cohort-head">
                <div className="cohort-name">
                  <span className="cohort-swatch" style={{background:color}}></span>
                  {c.key}
                </div>
                <div className="cohort-badges">
                  {isBest && <span className="cohort-badge up">▲ TOP</span>}
                  {isWorst && <span className="cohort-badge dn">▼ BOT</span>}
                </div>
              </div>

              <CohortRings reach={c.reach} color={color}/>

              <div className="cohort-stats">
                <div className="cohort-stat drillable" onClick={() => openPopout({kind:"drill", spec: window.DRILLS.byCohort(dim, c.key)})}><div className="k">Deals</div><div className="v">{c.deals.length}</div></div>
                <div className="cohort-stat"><div className="k">Win Rate</div><div className={"v " + (c.winRate >= 0.3 ? "up" : c.winRate >= 0.15 ? "fl" : "dn")}>{Math.round(c.winRate*100)}%</div></div>
                <div className="cohort-stat"><div className="k">Cycle</div><div className="v">{c.avgCycle}d</div></div>
                <div className="cohort-stat"><div className="k">ASP</div><div className="v mono-num">{window.RD.fmtMoneyShort(c.asp)}</div></div>
                <div className="cohort-stat drillable" onClick={() => openPopout({kind:"drill", spec: window.DRILLS.byCohort(dim, c.key, "Won")})}><div className="k">Won</div><div className="v up mono-num">{window.RD.fmtMoneyShort(c.wonAmt)}</div></div>
                <div className="cohort-stat drillable" onClick={() => openPopout({kind:"drill", spec: window.DRILLS.byCohort(dim, c.key)})}><div className="k">Open Pipe</div><div className="v mono-num">{window.RD.fmtMoneyShort(c.openAmt)}</div></div>
              </div>

              <div className="cohort-funnel">
                {[
                  ["Disc","Discovery",c.stageBreakdown.Discovery],
                  ["SQL","SQL",c.stageBreakdown.SQL],
                  ["Prop","Proposal",c.stageBreakdown.Proposal],
                  ["Neg","Negotiation",c.stageBreakdown.Negotiation],
                  ["Vrb","Verbal",c.stageBreakdown.Verbal],
                  ["Won","Won",c.stageBreakdown.Won],
                  ["Lost","Lost",c.stageBreakdown.Lost],
                ].map(([s, stage, n]) => (
                  <div key={s} className={"cohort-fnl-cell" + (n > 0 ? " drillable" : "")}
                       onClick={n > 0 ? () => openPopout({kind:"drill", spec: window.DRILLS.byCohort(dim, c.key, stage)}) : undefined}
                       style={{
                         opacity: n === 0 ? 0.25 : 1,
                         background: s === "Won" ? "rgba(74,222,128,.18)"
                                   : s === "Lost" ? "rgba(255,107,107,.14)" : "transparent"
                       }}>
                    <div className="cohort-fnl-n">{n}</div>
                    <div className="cohort-fnl-l">{s}</div>
                  </div>
                ))}
              </div>

              <div className="cohort-foot">
                <span className="dim">Top deal:</span>
                {(() => {
                  const top = [...c.deals].sort((a,b) => b.amount - a.amount)[0];
                  return top ? (
                    <span className="cohort-top-deal" onClick={() => openPopout({kind:"deal", id:top.id})}>
                      <b>{top.account}</b> · {window.RD.fmtMoneyShort(top.amount)} · {top.stage}
                    </span>
                  ) : null;
                })()}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {viewMode === "leaderboard" && (
        <div className="zone" style={{margin:"8px 8px 0"}}>
          <div className="zone-h"><span>LEADERBOARD · BY {metric.toUpperCase()}</span><span className="dim">{sorted.length} cohorts · click row to drill</span></div>
          <div className="cohort-leaderboard">
            {sorted.map((c, i) => {
              const color = COHORT_COLORS[i % COHORT_COLORS.length];
              const maxVal = metric === "winRate" ? Math.max(...sorted.map(x => x.winRate), 0.01)
                          : metric === "wonAmt" ? Math.max(...sorted.map(x => x.wonAmt), 1)
                          : metric === "totalAmt" ? Math.max(...sorted.map(x => x.totalAmt), 1)
                          : metric === "asp" ? Math.max(...sorted.map(x => x.asp), 1)
                          : metric === "avgCycle" ? Math.max(...sorted.map(x => x.avgCycle), 1)
                          : Math.max(...sorted.map(x => x.deals.length), 1);
              const val = metric === "winRate" ? c.winRate : metric === "wonAmt" ? c.wonAmt : metric === "totalAmt" ? c.totalAmt : metric === "asp" ? c.asp : metric === "avgCycle" ? c.avgCycle : c.deals.length;
              return (
                <div key={c.key} className="cohort-leader-row" onClick={() => openPopout({kind:"drill", spec: window.DRILLS.byCohort(dim, c.key)})}>
                  <span className="cohort-leader-rank">{i+1}</span>
                  <span className="cohort-leader-name">
                    <span className="cohort-swatch" style={{background:color}}></span>
                    {c.key}
                    {i === 0 && <span className="cohort-badge up">▲ TOP</span>}
                    {i === sorted.length - 1 && sorted.length > 1 && <span className="cohort-badge dn">▼ BOT</span>}
                  </span>
                  <span className="cohort-leader-stat">{c.deals.length}</span>
                  <span className={"cohort-leader-stat " + (c.winRate >= 0.3 ? "up" : c.winRate >= 0.15 ? "fl" : "dn")}>{Math.round(c.winRate*100)}%</span>
                  <span className="cohort-leader-stat">{c.avgCycle}d</span>
                  <span className="cohort-leader-stat mono-num">{window.RD.fmtMoneyShort(c.asp)}</span>
                  <div className="cohort-leader-bar">
                    <div className="cohort-leader-bar-fill" style={{width: Math.min(100, val/maxVal*100) + "%", background: color}}></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Comparison row — head to head */}
      {sorted.length >= 2 && (
        <div className="zone" style={{marginTop:8}}>
          <div className="zone-h"><span>HEAD-TO-HEAD · {sorted.length} COHORTS</span><span className="dim">sorted by {metric}</span></div>
          <div style={{padding:"4px 14px"}}>
            <CohortCompare cohorts={sorted}/>
          </div>
        </div>
      )}
    </>
  );
}

// ---- side-by-side concentric ring for one cohort -----------------------
function CohortRings({ reach, color }) {
  const radii = [56, 46, 36, 26, 16];
  const opacities = [.32, .48, .62, .78, 1];
  const series = [
    { r: 56, pct: reach.sql,  op: .35 },
    { r: 46, pct: reach.prop, op: .50 },
    { r: 36, pct: reach.neg,  op: .68 },
    { r: 26, pct: reach.verb, op: .85 },
    { r: 16, pct: reach.won,  op: 1.0 }
  ];
  return (
    <svg width="140" height="140" viewBox="-70 -70 140 140" style={{display:"block", margin:"6px auto"}}>
      <g fill="none" stroke="var(--hair)" strokeWidth="8">
        {radii.map(r => <circle key={r} r={r}/>)}
      </g>
      <g fill="none" strokeWidth="8" strokeLinecap="butt" transform="rotate(-90)">
        {series.map(s => {
          const c = 2 * Math.PI * s.r;
          const dash = c * Math.min(1, s.pct);
          return <circle key={s.r} r={s.r} stroke={color} strokeDasharray={dash + " " + c} opacity={s.op}/>;
        })}
      </g>
      <text y="-1" textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--text)" fontFamily="JetBrains Mono, monospace">
        {Math.round(reach.won * 100)}%
      </text>
      <text y="13" textAnchor="middle" fontSize="8" fill="var(--muted)" letterSpacing=".12em" fontFamily="JetBrains Mono, monospace">WON RATE</text>
    </svg>
  );
}

// ---- comparison row (bars on shared scale) ------------------------------
function CohortCompare({ cohorts }) {
  const maxWR = Math.max(...cohorts.map(c => c.winRate), 0.01);
  const maxCycle = Math.max(...cohorts.map(c => c.avgCycle), 1);
  const maxASP = Math.max(...cohorts.map(c => c.asp), 1);
  const maxWon = Math.max(...cohorts.map(c => c.wonAmt), 1);

  return (
    <table className="cohort-compare">
      <thead>
        <tr>
          <th style={{width:120, textAlign:"left"}}>Cohort</th>
          <th style={{width:50, textAlign:"right"}}>N</th>
          <th>Win Rate</th>
          <th>Cycle (lower better)</th>
          <th>ASP</th>
          <th>Won $</th>
        </tr>
      </thead>
      <tbody>
        {cohorts.map((c, i) => (
          <tr key={c.key}>
            <td><span className="cohort-swatch" style={{background:COHORT_COLORS[i % COHORT_COLORS.length]}}></span><b>{c.key}</b></td>
            <td className="num">{c.deals.length}</td>
            <td><BarCell value={c.winRate} max={maxWR} label={Math.round(c.winRate*100) + "%"} color="var(--green)"/></td>
            <td><BarCell value={c.avgCycle} max={maxCycle} label={c.avgCycle + "d"} color="var(--yellow)" invert/></td>
            <td><BarCell value={c.asp} max={maxASP} label={window.RD.fmtMoneyShort(c.asp)} color="var(--accent)"/></td>
            <td><BarCell value={c.wonAmt} max={maxWon} label={window.RD.fmtMoneyShort(c.wonAmt)} color="var(--blue)"/></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BarCell({ value, max, label, color, invert }) {
  const w = max > 0 ? Math.min(100, (value/max)*100) : 0;
  return (
    <div className="cohort-bar-cell">
      <div className="cohort-bar-track">
        <div className="cohort-bar-fill" style={{width: w + "%", background: color, opacity: invert ? (1 - w/100) * 0.7 + 0.3 : 1}}></div>
      </div>
      <span className="cohort-bar-label">{label}</span>
    </div>
  );
}

Object.assign(window, { CohortsPage });
