/* =========================================================================
   LIFECYCLE — full end-to-end funnel from demand to renewal
   Volume / dollars / velocity / quality bands across each lifecycle stage.
   Every cell drills.
   ========================================================================= */

const { useState: useStateL, useMemo: useMemoL } = React;

function LifecyclePage() {
  const { openPopout } = useApp();
  const [horizon, setHorizon] = useStateL("QTD");

  // Horizon multipliers (synth — represents scope of the data window)
  const horizonMult = horizon === "WTD" ? 0.08
                    : horizon === "QTD" ? 1.0
                    : horizon === "L90" ? 1.0
                    : horizon === "L12M" ? 4.2 : 1.0;

  // Build lifecycle data from current DEALS / RENEWALS as a baseline,
  // then layer plausible top-of-funnel numbers.
  const data = useMemoL(() => {
    const won = window.RD.DEALS.filter(d => d.stage === "Closed Won");
    const open = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed"));
    const cmt = open.filter(d => d.forecast === "Commit");
    const wonAmt = won.reduce((s,d) => s+d.amount, 0);
    const openAmt = open.reduce((s,d) => s+d.amount, 0);
    const cmtAmt = cmt.reduce((s,d) => s+d.amount, 0);
    const totalArr = window.RD.RENEWALS.reduce((s,r) => s+r.arr, 0);
    return {
      mql:    Math.round(14820 * horizonMult),
      sal:     Math.round(1840 * horizonMult),
      sql:      Math.round(699 * horizonMult),
      commit:   cmt.length,
      won:      Math.round(won.length * (horizon === "L12M" ? 3.6 : 1)),
      renewed:  window.RD.RENEWALS.filter(r => r.churnSig <= 30).length,
      atRisk:   window.RD.RENEWALS.filter(r => r.churnSig > 65).length,
      openDeals: open.length,
      openAmt,
      cmtAmt,
      wonAmt: Math.round(wonAmt * (horizon === "L12M" ? 3.6 : horizon === "WTD" ? 0.08 : 1)),
      arr: totalArr,
      arrAtRisk: window.RD.RENEWALS.filter(r => r.churnSig > 65).reduce((s,r) => s+r.arr, 0)
    };
  }, [horizon]);

  const conv = [
    { from: "MQL", to: "SAL",    pct: data.sal / data.mql, num: data.sal, den: data.mql,  delta: "▲ +0.6pt", tone: "up" },
    { from: "SAL", to: "SQL",    pct: data.sql / data.sal, num: data.sql, den: data.sal,  delta: "▼ −1.2pt", tone: "dn" },
    { from: "SQL", to: "CMT",    pct: data.commit / data.sql, num: data.commit, den: data.sql, delta: "▲ +0.8pt", tone: "up" },
    { from: "CMT", to: "WON",    pct: data.won / Math.max(1, data.commit), num: data.won, den: data.commit, delta: "▼ −4.1pt", tone: "dn" },
    { from: "WON", to: "RENEW",  pct: 0.91, num: 62, den: 68, delta: "GRR 91% · NRR 108%", tone: "up" }
  ];

  return (
    <>
      {/* KPI strip — band totals */}
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
        <div className="kpi-cell">
          <div className="k">MQL · QTD</div>
          <div className="v">{data.mql.toLocaleString()}</div>
          <div className="d up">▲ 12.4%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">SQL</div>
          <div className="v">{data.sql.toLocaleString()}</div>
          <div className="d dn">▼ −1.2pt</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}>
          <div className="k">Open Deals <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{data.openDeals}</div>
          <div className="d up">{window.RD.fmtMoneyShort(data.openAmt)}</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}>
          <div className="k">Commit <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{data.commit}</div>
          <div className="d dim">{window.RD.fmtMoneyShort(data.cmtAmt)}</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>
          <div className="k">Won QTD <span className="kpi-drill-chev">↗</span></div>
          <div className="v up">{data.won}</div>
          <div className="d up">{window.RD.fmtMoneyShort(data.wonAmt)}</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}>
          <div className="k">Renewal Book <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{window.RD.fmtMoneyShort(data.arr)}</div>
          <div className="d dim">all up</div>
        </div>
        <div className="kpi-cell problem" onClick={() => openPopout({kind:"drill", preset:"arrAtRisk"})} style={{cursor:"pointer"}}>
          <div className="k">ARR At Risk <span className="problem-dot"></span> <span className="kpi-drill-chev">↗</span></div>
          <div className="v dn">{window.RD.fmtMoneyShort(data.arrAtRisk)}</div>
          <div className="d dim">{data.atRisk} accounts</div>
        </div>
      </div>

      <Tape label="LIFECYCLE TAPE"/>

      {/* Top — funnel concentric + conversion rates */}
      <div className="dash-grid" style={{gridTemplateColumns:"1.2fr 1fr", padding:"8px 8px 0"}}>
        <div className="dash-card">
          <div className="dash-card-h">
            <span>END-TO-END FUNNEL · CONCENTRIC</span>
            <div className="lc-horizon">
              {["WTD","QTD","L90","L12M"].map(h => (
                <span key={h} className={"chip" + (horizon === h ? " on" : "")} onClick={() => setHorizon(h)}>{h}</span>
              ))}
            </div>
          </div>
          <ConcentricRings
            totalLabel="MQL TOTAL"
            totalValue={data.mql.toLocaleString()}
            stages={[
              { stage:"DEMAND",  color:"var(--b1)", pctOfTop:1.00, count:data.mql, delta:"▲ 12.4%", deltaTone:"up" },
              { stage:"SAL",     color:"var(--b2)", pctOfTop:data.sal/data.mql, count:data.sal, delta:"▲ +0.6pt", deltaTone:"up" },
              { stage:"SQL",     color:"var(--b3)", pctOfTop:data.sql/data.mql, count:data.sql, delta:"▼ −1.2pt", deltaTone:"dn", drill: window.DRILLS && window.DRILLS.byStage("SQL") },
              { stage:"COMMIT",  color:"var(--b4)", pctOfTop:data.commit/data.mql, count:data.commit, delta:"▲ +0.8pt", deltaTone:"up", drill: window.DRILLS && window.DRILLS.commitDeals() },
              { stage:"WON",     color:"var(--b5)", pctOfTop:data.won/data.mql, count:data.won, delta:"▼ CMT→WON", deltaTone:"dn", drill: window.DRILLS && window.DRILLS.wonQ() }
            ]}/>
          <div style={{marginTop:10, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)"}}>
            End-to-end yield <b className="amber mono-num">{((data.won/data.mql)*100).toFixed(2)}%</b> · benchmark <b className="mono-num">0.38%</b>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-h"><span>STAGE-TO-STAGE CONVERSION · {horizon}</span></div>
          <div className="lc-conv">
            {conv.map(c => (
              <div key={c.from + c.to} className="lc-conv-row drillable"
                   onClick={() => {
                     const stageMap = {SAL:"SQL", SQL:"Proposal", CMT:"Verbal", WON:"Closed Won"};
                     const stage = stageMap[c.to];
                     if (stage && window.DRILLS) openPopout({kind:"drill", spec: window.DRILLS.byStage(stage)});
                   }}>
                <div className="lc-conv-pair">
                  <span className="lc-conv-from">{c.from}</span>
                  <span className="lc-conv-arrow">→</span>
                  <span className="lc-conv-to">{c.to}</span>
                </div>
                <div className="lc-conv-pct">{Math.round(c.pct*100)}%</div>
                <div className="lc-conv-bar">
                  <div className="lc-conv-bar-fill" style={{width: Math.min(100, c.pct*100*2.5) + "%", background: c.tone === "up" ? "var(--green)" : "var(--red)"}}></div>
                </div>
                <div className="lc-conv-detail">{c.num.toLocaleString()} / {c.den.toLocaleString()}</div>
                <div className={"lc-conv-delta " + c.tone}>{c.delta}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Metric ladder */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>METRIC LADDER · {horizon} · DRILL ANY CELL</span><span className="dim">band × metric grid</span></div>
        <MetricLadder data={data} openPopout={openPopout}/>
      </div>
    </>
  );
}

// ---- Metric Ladder ------------------------------------------------------
function MetricLadder({ data, openPopout }) {
  // Each row category, each column = lifecycle band
  // Cells: {k, v, d, tone, drill}
  const D = window.DRILLS;
  const cells = (drill) => drill ? () => openPopout({kind:"drill", spec: drill}) : undefined;

  const bands = ["DEMAND","ENGAGE","PIPELINE","FORECAST","WON","RENEW"];
  const swatches = ["var(--b1)","var(--b2)","var(--b3)","var(--b4)","var(--b5)","var(--b6)"];

  const rows = [
    {
      label: "VOLUME",
      cells: [
        { k:"Inbounds",       v:"8,420",   d:"▲ 12.4%",  tone:"up", drill: D && D.campaignsActive() },
        { k:"Touches",        v:"38,412",  d:"▲ 4.2%",   tone:"up", drill: D && D.campaignsActive() },
        { k:"Open deals",     v:data.openDeals, d:"▲ 18", tone:"up", drill: D && D.openPipe() },
        { k:"Commit deals",   v:data.commit, d:"▼ 4 slipped", tone:"dn", drill: D && D.commitDeals() },
        { k:"Won deals",      v:data.won,   d:"▲ 9 MoM",  tone:"up", drill: D && D.wonQ() },
        { k:"Up for renewal", v:142,         d:"— flat",   tone:"fl", drill: D && D.renewalsAll() }
      ]
    },
    {
      label: "DOLLARS",
      cells: [
        { k:"Pipe-gen $",  v:"$22.4M", d:"▲ +$1.8M", tone:"up", drill: D && D.openPipe() },
        { k:"Sourced $",   v:"$31.6M", d:"▲ +$2.4M", tone:"up", drill: D && D.campaignsActive() },
        { k:"Open pipe",   v:window.RD.fmtMoneyShort(data.openAmt), d:"▲ 6.3%", tone:"up", drill: D && D.openPipe() },
        { k:"Commit",      v:window.RD.fmtMoneyShort(data.cmtAmt),  d:"▼ −$840K", tone:"dn", drill: D && D.commitDeals() },
        { k:"Booked",      v:window.RD.fmtMoneyShort(data.wonAmt), d:"▲ +$2.1M", tone:"up", drill: D && D.wonQ() },
        { k:"ARR at risk", v:window.RD.fmtMoneyShort(data.arrAtRisk), d:"▼ "+data.atRisk+" whales", tone:"dn", drill: D && D.arrAtRisk() }
      ]
    },
    {
      label: "VELOCITY",
      cells: [
        { k:"MQL → SAL",  v:"3.4 d",  d:"▲ −0.4d", tone:"up", drill: D && D.campaignsActive() },
        { k:"SAL → SQL",  v:"11.2 d", d:"— flat",  tone:"fl", drill: D && D.byStage("SQL") },
        { k:"SQL → CMT",  v:"28 d",   d:"▼ +3d",   tone:"dn", drill: D && D.commitDeals() },
        { k:"CMT → close",v:"19 d",   d:"▲ −2d",   tone:"up", drill: D && D.commitDeals() },
        { k:"Cycle (full)", v:"62 d", d:"▼ +4d",   tone:"dn", drill: D && D.wonQ() },
        { k:"Save cycle", v:"18 d",  d:"— flat",   tone:"fl", drill: D && D.renewalsAll() }
      ]
    },
    {
      label: "QUALITY",
      cells: [
        { k:"ICP fit %",    v:"68%",   d:"▲ +3pt",   tone:"up", drill: D && D.campaignsActive() },
        { k:"SAL %",        v:"12.4%", d:"▲ +0.6pt", tone:"up", drill: D && D.byStage("SQL") },
        { k:"SQL conv %",   v:"38.0%", d:"▼ −1.2pt", tone:"dn", drill: D && D.byStage("SQL") },
        { k:"Forecast acc.",v:"94%",   d:"▲ +2pt",   tone:"up", drill: D && D.commitDeals() },
        { k:"Win rate",     v:"27.4%", d:"▲ +1.1pt", tone:"up", drill: D && D.wonQ() },
        { k:"GRR · NRR",    v:"91 · 108", d:"▼ GRR −0.8pt", tone:"dn", drill: D && D.renewalsAll() }
      ]
    },
    {
      label: "VS PLAN",
      cells: [
        { k:"vs MQL plan",   v:"112%", d:"▲ +12pt", tone:"up", drill: D && D.campaignsActive() },
        { k:"vs touch plan", v:"96%",  d:"— flat",  tone:"fl", drill: D && D.topReps() },
        { k:"Coverage",      v:"3.7×", d:"target 4×", tone:"fl", drill: D && D.openPipe() },
        { k:"vs target",     v:"84%",  d:"▼ gap $4.2M", tone:"dn", drill: D && D.bestCase() },
        { k:"Quota att.",    v:"84%",  d:"— flat",  tone:"fl", drill: D && D.topReps() },
        { k:"vs renew plan", v:"88%",  d:"▼ −3pt",  tone:"dn", drill: D && D.renewalsAll() }
      ]
    }
  ];

  return (
    <div className="ladder">
      <div className="ladder-h"></div>
      {bands.map((b, i) => (
        <div key={b} className="ladder-h"><span className="ladder-sw" style={{background:swatches[i]}}></span>{b}</div>
      ))}
      {rows.map(row => (
        <React.Fragment key={row.label}>
          <div className="ladder-rh">{row.label}</div>
          {row.cells.map((c, i) => (
            <div key={i} className={"ladder-c" + (c.drill ? " drillable" : "")} onClick={cells(c.drill)}>
              <div className="k">{c.k}{c.drill && <span className="kpi-drill-chev" style={{opacity:.5}}> ↗</span>}</div>
              <div className={"v"}>{c.v}</div>
              <div className={"d " + (c.tone || "")}>{c.d}</div>
            </div>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

Object.assign(window, { LifecyclePage, MetricLadder });
