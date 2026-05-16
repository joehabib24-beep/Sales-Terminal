/* =========================================================================
   FORECAST · REPS · ACCOUNTS · CAMPAIGNS · RENEWALS · DASH screens
   ========================================================================= */

const { useState, useMemo } = React;

function KpiSub({ children }) {
  const { tweaks } = useApp();
  if (tweaks.featNarrativeKpis === false) return null;
  return <div className="kpi-plain dim">{children}</div>;
}

// ---------- FORECAST: Options-chain grid + rep rollup --------------------
function ForecastPage() {
  const { openPopout, scope } = useApp();

  const orgReps = window.RD.REPS;
  const visibleReps = window.RD.visibleReps ? window.RD.visibleReps(scope) : orgReps;
  const rowReps = scope && scope.mode !== "all" ? visibleReps : orgReps;

  const repRow = (r) => {
    const dd = window.RD.dealsForRep(r.id).filter(d => !d.stage.startsWith("Closed"));
    const commit = dd.filter(d => d.forecast === "Commit").reduce((s,d)=>s+d.amount,0);
    const best   = dd.filter(d => d.forecast === "Best Case").reduce((s,d)=>s+d.amount,0);
    const pipe   = dd.filter(d => d.forecast === "Pipeline").reduce((s,d)=>s+d.amount,0);
    const target = r.quotaQ;
    const closed = r.closedQ;
    const gap = target - closed - commit;
    const callable = closed + commit;
    const upside = closed + commit + best;
    return { r, commit, best, pipe, target, closed, gap, callable, upside, dealCount: dd.length };
  };

  const rows = rowReps.map(repRow).sort((a,b) => b.target - a.target);
  const orgRows = orgReps.map(repRow);

  const tot = orgRows.reduce((a,r) => ({
    commit: a.commit + r.commit, best: a.best + r.best, pipe: a.pipe + r.pipe,
    target: a.target + r.target, closed: a.closed + r.closed, callable: a.callable + r.callable, upside: a.upside + r.upside
  }), {commit:0,best:0,pipe:0,target:0,closed:0,callable:0,upside:0});

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7,1fr)"}}>
        <div className="kpi-cell"><div className="k">Target Q</div><div className="v">{window.RD.fmtMoneyShort(tot.target)}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}><div className="k">Closed <span className="kpi-drill-chev">↗</span></div><div className="v up">{window.RD.fmtMoneyShort(tot.closed)}</div></div>
        <div className="kpi-cell kpi-drill" data-hub-focus="commit" onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}><div className="k">Commit <span className="kpi-drill-chev">↗</span></div><div className="v up">{window.RD.fmtMoneyShort(tot.commit)}</div></div>
        <div className="kpi-cell kpi-drill" data-hub-focus="callable" onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}><div className="k">Callable <span className="kpi-drill-chev">↗</span></div><div className="v">{window.RD.fmtMoneyShort(tot.callable)}</div><div className="d dim">closed+commit</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"bestCase"})}><div className="k">Best Case <span className="kpi-drill-chev">↗</span></div><div className="v fl">{window.RD.fmtMoneyShort(tot.best)}</div></div>
        <div className={"kpi-cell kpi-drill" + (tot.callable < tot.target ? " problem" : "")} onClick={() => openPopout({kind:"drill", preset:"bestCase"})}><div className="k">Gap to Target {tot.callable < tot.target && <span className="problem-dot"></span>}<span className="kpi-drill-chev">↗</span></div><div className={"v " + (tot.callable < tot.target ? "dn" : "up")}>{tot.callable >= tot.target ? "+" : "−"}{window.RD.fmtMoneyShort(Math.abs(tot.target - tot.callable))}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"bestCase"})}><div className="k">Upside <span className="kpi-drill-chev">↗</span></div><div className="v">{window.RD.fmtMoneyShort(tot.upside)}</div><div className="d dim">+best</div></div>
      </div>
      <Tape label="FCST TAPE"/>

      <ForecastAccuracyStrip/>

      <div className="dash-grid" style={{gridTemplateColumns:"1fr 1fr 1fr", padding:"8px 8px 0"}}>
        <div className="dash-card">
          <div className="dash-card-h"><span>Q ATTAINMENT RINGS</span><span className="dim">closed→commit→best</span></div>
          <div className="rings-row">
            <Ring label="Closed" value={tot.closed} target={tot.target} color="var(--green)"/>
            <Ring label="+Commit" value={tot.callable} target={tot.target} color="var(--accent)"/>
            <Ring label="+Best" value={tot.upside} target={tot.target} color="var(--yellow)"/>
            <Ring label="Pipe Cov" value={tot.pipe} target={tot.target * 3} color="var(--blue)" displayOverride={(tot.pipe / tot.target).toFixed(1) + "×"}/>
          </div>
        </div>
        <div className="dash-card">
          <div className="dash-card-h"><span>Q WATERFALL · TARGET ACCOUNTING</span><span className="dim">$M</span></div>
          <Waterfall wf={{
            opening: tot.target,
            added:   tot.commit,
            pulled:  tot.best,
            slipped: Math.max(0, tot.target - tot.callable),
            removed: tot.pipe * 0.04,
            ending:  tot.upside
          }}/>
        </div>
        <div className="dash-card">
          <div className="dash-card-h"><span>REP COVERAGE BULLETS</span><span className="dim">vs Q target</span></div>
          {rows.slice(0, 8).map(({r, callable, target}) => (
            <BulletBar key={r.id} name={r.name} value={callable} target={target}
                       max={Math.max(target, callable)*1.2}
                       drill={window.DRILLS.byRep(r.id)}/>
          ))}
        </div>
      </div>

      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>OPTIONS CHAIN · COMMIT / BEST / PIPE BY REP</span><span className="dim">{rows.length} reps · click row to drill</span></div>
        <div style={{overflow:"auto", maxHeight:"calc(100vh - 280px)"}}>
          <table className="options-chain">
            <thead>
              <tr>
                <th className="left">Rep</th><th className="left">Pod</th>
                <th>Target</th><th>Closed</th><th>Commit</th><th>Callable</th>
                <th>vs Tgt</th><th>Best</th><th>Pipe</th><th>Upside</th>
                <th>Deals</th><th>Cov</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({r, commit, best, pipe, target, closed, callable, upside, dealCount}) => {
                const att = callable / target;
                const probl = att < 0.55 && r.ramped;
                return (
                  <tr key={r.id} onClick={() => openPopout({kind:"rep", id:r.id})} style={{cursor:"pointer"}} className={probl ? "problem-row" : ""}>
                    <td className="left">
                      {probl && <span className="problem-dot"></span>}
                      <b>{r.name}</b>
                    </td>
                    <td className="left dim" style={{fontSize:10}}>{r.pod.replace("Pod ","").replace(" — ", " ")}</td>
                    <td>{window.RD.fmtMoneyShort(target)}</td>
                    <td className="up">{window.RD.fmtMoneyShort(closed)}</td>
                    <td className="commit">{window.RD.fmtMoneyShort(commit)}</td>
                    <td className="strike" style={{position:"static", color: callable >= target ? "var(--green)" : "var(--text)"}}>{window.RD.fmtMoneyShort(callable)}</td>
                    <td className={callable >= target ? "up" : "dn"}>{(callable >= target ? "+" : "") + window.RD.fmtMoneyShort(callable - target)}</td>
                    <td className="best">{window.RD.fmtMoneyShort(best)}</td>
                    <td className="dim">{window.RD.fmtMoneyShort(pipe)}</td>
                    <td>{window.RD.fmtMoneyShort(upside)}</td>
                    <td>{dealCount}</td>
                    <td className={r.pipelineCoverage > 3 ? "up" : "fl"}>{r.pipelineCoverage}×</td>
                  </tr>
                );
              })}
              <tr style={{background:"var(--panel-2)", fontWeight:700}}>
                <td className="left amber">TOTAL</td><td></td>
                <td className="amber">{window.RD.fmtMoneyShort(tot.target)}</td>
                <td className="up">{window.RD.fmtMoneyShort(tot.closed)}</td>
                <td className="commit">{window.RD.fmtMoneyShort(tot.commit)}</td>
                <td className="strike" style={{position:"static"}}>{window.RD.fmtMoneyShort(tot.callable)}</td>
                <td className={tot.callable >= tot.target ? "up" : "dn"}>{(tot.callable >= tot.target ? "+" : "") + window.RD.fmtMoneyShort(tot.callable - tot.target)}</td>
                <td className="best">{window.RD.fmtMoneyShort(tot.best)}</td>
                <td className="dim">{window.RD.fmtMoneyShort(tot.pipe)}</td>
                <td>{window.RD.fmtMoneyShort(tot.upside)}</td>
                <td></td><td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---------- REPS: Trader floor tile grid --------------------------------
function RepsPage() {
  const { openPopout, scope } = useApp();
  const orgReps = window.RD.REPS;
  const visibleReps = window.RD.visibleReps ? window.RD.visibleReps(scope) : orgReps;
  const allReps = [...visibleReps].sort((a,b) => b.attainmentQ - a.attainmentQ);
  const [bandFilter, setBandFilter] = useState("all");

  // Apply band filter
  const reps = allReps.filter(r => {
    if (bandFilter === "all") return true;
    if (bandFilter === "over") return r.attainmentQ >= 1;
    if (bandFilter === "track") return r.attainmentQ >= 0.55 && r.attainmentQ < 1;
    if (bandFilter === "cold") return r.ramped && r.attainmentQ < 0.55;
    if (bandFilter === "ramp") return !r.ramped;
    return true;
  });

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(6,1fr)"}}>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"topReps"})}><div className="k">Reps <span className="kpi-drill-chev">↗</span></div><div className="v">{scope && scope.mode !== "all" ? visibleReps.length + " / " + orgReps.length : orgReps.length}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"topReps"})}><div className="k">Avg Att <span className="kpi-drill-chev">↗</span></div><div className="v">{Math.round(orgReps.reduce((s,r)=>s+r.attainmentQ,0)/orgReps.length*100)}%</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => setBandFilter("over")}><div className="k">{">100%"} <span className="kpi-drill-chev">↗</span></div><div className="v up">{orgReps.filter(r => r.attainmentQ >= 1).length}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => setBandFilter("track")}><div className="k">{"55-99%"} <span className="kpi-drill-chev">↗</span></div><div className="v fl">{orgReps.filter(r => r.attainmentQ >= 0.55 && r.attainmentQ < 1).length}</div></div>
        <div className={"kpi-cell" + (window.RD.problemZones.coldReps > 0 ? " problem" : "")} onClick={() => setBandFilter("cold")} style={{cursor:"pointer"}}><div className="k">Cold {window.RD.problemZones.coldReps > 0 && <span className="problem-dot"></span>}</div><div className="v dn">{window.RD.problemZones.coldReps}</div><div className="d dim">click to filter</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => setBandFilter("ramp")}><div className="k">Ramping <span className="kpi-drill-chev">↗</span></div><div className="v">{orgReps.filter(r => !r.ramped).length}</div></div>
      </div>
      <Tape label="REP TAPE"/>

      <div className="dash-grid" style={{gridTemplateColumns:"1fr 2fr", padding:"8px 8px 0"}}>
        <div className="dash-card">
          <div className="dash-card-h"><span>ATTAINMENT DISTRIBUTION</span><span className="dim">click ring to filter</span></div>
          <div style={{display:"grid", gridTemplateColumns:"repeat(4, 1fr)", gap:8, padding:"4px 0 8px"}}>
            <div onClick={() => setBandFilter(bandFilter === "over" ? "all" : "over")} style={{cursor:"pointer", padding:6, background: bandFilter==="over" ? "rgba(74,222,128,.10)" : "transparent", border: bandFilter==="over" ? "1px solid var(--green)" : "1px solid transparent"}}>
              <MiniRing pct={allReps.filter(r => r.attainmentQ >= 1).length / allReps.length} label="≥100%" color="var(--green)"/>
            </div>
            <div onClick={() => setBandFilter(bandFilter === "track" ? "all" : "track")} style={{cursor:"pointer", padding:6, background: bandFilter==="track" ? "rgba(255,219,128,.10)" : "transparent", border: bandFilter==="track" ? "1px solid var(--yellow)" : "1px solid transparent"}}>
              <MiniRing pct={allReps.filter(r => r.attainmentQ >= 0.55 && r.attainmentQ < 1).length / allReps.length} label="55-99%" color="var(--yellow)"/>
            </div>
            <div onClick={() => setBandFilter(bandFilter === "cold" ? "all" : "cold")} style={{cursor:"pointer", padding:6, background: bandFilter==="cold" ? "rgba(255,107,107,.10)" : "transparent", border: bandFilter==="cold" ? "1px solid var(--red)" : "1px solid transparent"}}>
              <MiniRing pct={allReps.filter(r => r.ramped && r.attainmentQ < 0.55).length / allReps.length} label="COLD" color="var(--red)"/>
            </div>
            <div onClick={() => setBandFilter(bandFilter === "ramp" ? "all" : "ramp")} style={{cursor:"pointer", padding:6, background: bandFilter==="ramp" ? "rgba(125,211,252,.10)" : "transparent", border: bandFilter==="ramp" ? "1px solid var(--blue)" : "1px solid transparent"}}>
              <MiniRing pct={allReps.filter(r => !r.ramped).length / allReps.length} label="RAMP" color="var(--blue)"/>
            </div>
          </div>
          {bandFilter !== "all" && (
            <div style={{marginTop:8, paddingTop:8, borderTop:"1px solid var(--hair)", display:"flex", justifyContent:"space-between", alignItems:"center", fontSize:10.5}}>
              <span className="dim">FILTER: <b className="amber">{bandFilter.toUpperCase()}</b> · {reps.length} reps</span>
              <span className="btn" onClick={() => setBandFilter("all")}>CLEAR</span>
            </div>
          )}
        </div>
        <div className="dash-card">
          <div className="dash-card-h"><span>TOP REPS · CALLABLE vs TARGET</span><span className="dim">closed + commit</span></div>
          {allReps.slice(0, 6).map(r => {
            const dd = window.RD.dealsForRep(r.id).filter(d => !d.stage.startsWith("Closed"));
            const commit = dd.filter(d => d.forecast === "Commit").reduce((s,d)=>s+d.amount,0);
            const callable = r.closedQ + commit;
            return <BulletBar key={r.id} name={r.name} value={callable} target={r.quotaQ} max={Math.max(r.quotaQ, callable)*1.2} drill={window.DRILLS.byRep(r.id)}/>;
          })}
        </div>
      </div>

      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h">
          <span>REP DESK · {reps.length}{bandFilter !== "all" ? " of " + allReps.length : ""}</span>
          <span className="dim">sorted by attainment · click tile</span>
        </div>
        <div className="rep-tiles">
          {reps.map(r => {
            const isProb = r.ramped && r.attainmentQ < 0.55;
            const fillPct = Math.min(150, r.attainmentQ * 100);
            const tone = r.attainmentQ >= 1 ? "up" : r.attainmentQ >= 0.55 ? "fl" : "dn";
            // Vary spark: each rep gets unique amplitude, phase, slope based on their stats
            const seedNum = r.id.length * 7 + Math.round(r.attainmentQ * 31);
            const amp = 0.15 + (seedNum % 7) * 0.04;
            const phase = (seedNum % 11) * 0.5;
            const slope = (r.attainmentQ - 0.6) * 0.04;
            const noiseSeed = (seedNum % 13) * 0.31;
            const spark = Array.from({length:13}, (_, i) => {
              const n = Math.sin(i*0.5 + phase + r.tenure) * amp + Math.cos(i*0.3 + noiseSeed) * amp * 0.5;
              return r.attainmentQ + slope * i + n;
            });
            const sparkColor = tone === "up" ? "var(--green)" : tone === "fl" ? "var(--yellow)" : "var(--red)";
            return (
              <div key={r.id} className={"rep-tile" + (isProb ? " problem" : "")} onClick={() => openPopout({kind:"rep", id:r.id})}>
                <div className="rep-tile-h">
                  <div>
                    {isProb && <span className="problem-dot"></span>}
                    <span className="rep-tile-name">{r.name}</span>
                    <div className="rep-tile-pod">{r.pod}</div>
                  </div>
                  {!r.ramped && <span className="tag w" style={{fontSize:8}}>RAMP</span>}
                </div>
                <div style={{display:"flex", alignItems:"baseline", gap:8}}>
                  <span className={"rep-tile-att " + tone}>{Math.round(r.attainmentQ*100)}%</span>
                  <span className="rep-tile-q">{window.RD.fmtMoneyShort(r.closedQ)}/{window.RD.fmtMoneyShort(r.quotaQ)}</span>
                </div>
                <div className="rep-tile-bar"><div className="rep-tile-bar-fill" style={{width: Math.min(100, fillPct) + "%", background: sparkColor}}></div></div>
                <MiniSpark data={spark} w={196} h={20} color={sparkColor}/>
                <div className="rep-tile-foot">
                  <span>cov {r.pipelineCoverage}×</span>
                  <span>WR {Math.round(r.winRate*100)}%</span>
                  <span>{r.lastWonDays}d</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

// ---------- ACCOUNTS: book of business -----------------------------------
function AccountsPage() {
  const { openPopout } = useApp();
  const [filter, setFilter] = useState("all");
  const accts = useMemo(() => {
    let a = [...window.RD.ACCOUNTS].sort((x,y) => y.arr - x.arr);
    if (filter === "red") a = a.filter(x => x.health === "RED");
    if (filter === "ENT") a = a.filter(x => x.segment === "ENT");
    return a;
  }, [filter]);

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(6,1fr)"}}>
        <div className="kpi-cell"><div className="k">Accounts</div><div className="v">{window.RD.ACCOUNTS.length}</div></div>
        <div className="kpi-cell"><div className="k">ARR</div><div className="v">{window.RD.fmtMoneyShort(window.RD.ACCOUNTS.reduce((s,a)=>s+a.arr,0))}</div></div>
        <div className="kpi-cell"><div className="k">ENT</div><div className="v">{window.RD.ACCOUNTS.filter(a=>a.segment==="ENT").length}</div></div>
        <div className="kpi-cell"><div className="k">Healthy</div><div className="v up">{window.RD.ACCOUNTS.filter(a=>a.health==="GREEN").length}</div></div>
        <div className="kpi-cell"><div className="k">Watch</div><div className="v fl">{window.RD.ACCOUNTS.filter(a=>a.health==="YELLOW").length}</div></div>
        <div className="kpi-cell problem"><div className="k">At Risk <span className="problem-dot"></span></div><div className="v dn">{window.RD.ACCOUNTS.filter(a=>a.health==="RED").length}</div></div>
      </div>
      <Tape label="ACCT TAPE"/>
      <div className="chip-row">
        <Chip on={filter==="all"} onClick={() => setFilter("all")}>ALL</Chip>
        <Chip on={filter==="ENT"} onClick={() => setFilter("ENT")}>ENT ONLY</Chip>
        <Chip on={filter==="red"} onClick={() => setFilter("red")}><span className="problem-dot" style={{width:5,height:5,marginRight:4}}></span>AT RISK</Chip>
      </div>
      <div className="zone">
        <div className="zone-h"><span>BOOK · {accts.length} ACCOUNTS</span></div>
        <div style={{overflow:"auto", maxHeight:"calc(100vh - 320px)"}}>
          <table className="book-table">
            <thead><tr>
              <th>Health</th><th>Account</th><th>Seg</th><th>Region</th><th>Vertical</th>
              <th style={{textAlign:"right"}}>ARR</th><th>Tenure</th><th>Products</th>
              <th style={{textAlign:"right"}}>Employees</th><th>Last Touch</th>
            </tr></thead>
            <tbody>
              {accts.map(a => (
                <tr key={a.id} onClick={() => openPopout({kind:"account", id:a.id})}
                    className={a.health === "RED" ? "problem-row" : ""}>
                  <td><span className={"health-pill " + a.health}></span></td>
                  <td><b>{a.name}</b> <span className="dim" style={{fontSize:10}}>{a.id}</span></td>
                  <td>{a.segment}</td>
                  <td className="dim">{a.region}</td>
                  <td className="dim">{a.vertical}</td>
                  <td className="num"><b>{window.RD.fmtMoney(a.arr)}</b></td>
                  <td>{a.tenure}y</td>
                  <td>{a.productCount}</td>
                  <td className="num dim">{a.employees.toLocaleString()}</td>
                  <td className={a.lastTouch > 21 ? "fl" : "dim"}>{a.lastTouch}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---------- CAMPAIGNS: demand source ROI ----------------------------------
function CampaignsPage() {
  const { openPopout } = useApp();
  const cs = [...window.RD.CAMPAIGNS].sort((a,b) => b.pipelineRatio - a.pipelineRatio);
  const totSpend = cs.reduce((s,c)=>s+c.spend,0);
  const totPipe = cs.reduce((s,c)=>s+c.oppsAmt,0);
  const totWon = cs.reduce((s,c)=>s+c.wonAmt,0);

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(5,1fr)"}}>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}><div className="k">Campaigns <span className="kpi-drill-chev">↗</span></div><div className="v">{cs.length}</div></div>
        <div className="kpi-cell kpi-drill" data-hub-focus="spend" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}><div className="k">Spend QTD <span className="kpi-drill-chev">↗</span></div><div className="v">{window.RD.fmtMoneyShort(totSpend)}</div></div>
        <div className="kpi-cell kpi-drill" data-hub-focus="pipe" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}><div className="k">Pipe Sourced <span className="kpi-drill-chev">↗</span></div><div className="v up">{window.RD.fmtMoneyShort(totPipe)}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}><div className="k">Won <span className="kpi-drill-chev">↗</span></div><div className="v up">{window.RD.fmtMoneyShort(totWon)}</div></div>
        <div className="kpi-cell" data-hub-focus="ratio"><div className="k">Avg Pipe Ratio</div><div className="v">{(totPipe/totSpend).toFixed(1)}×</div></div>
      </div>
      <Tape label="CMP TAPE"/>
      <div className="zone">
        <div className="zone-h"><span>DEMAND SOURCES · ROI</span></div>
        <div style={{overflow:"auto"}}>
          <table className="book-table">
            <thead><tr>
              <th>Campaign</th><th>Type</th><th>Status</th>
              <th style={{textAlign:"right"}}>Spend</th>
              <th style={{textAlign:"right"}}>Leads</th><th style={{textAlign:"right"}}>MQL</th><th style={{textAlign:"right"}}>SQL</th>
              <th style={{textAlign:"right"}}>Pipeline</th><th style={{textAlign:"right"}}>Won</th>
              <th style={{textAlign:"right"}}>Pipe Ratio</th><th style={{textAlign:"right"}}>CAC</th>
            </tr></thead>
            <tbody>
              {cs.map(c => {
                const probl = c.pipelineRatio < 3 && c.status === "Active";
                return (
                  <tr key={c.id} onClick={() => openPopout({kind:"campaign", id:c.id})}
                      className={probl ? "problem-row" : ""}>
                    <td><b>{c.name}</b></td>
                    <td className="dim">{c.type}</td>
                    <td><span className={"tag " + (c.status === "Active" ? "n" : c.status === "Paused" ? "w" : "c")}>{c.status}</span></td>
                    <td className="num">{window.RD.fmtMoney(c.spend)}</td>
                    <td className="num dim">{c.leads.toLocaleString()}</td>
                    <td className="num dim">{c.mqls.toLocaleString()}</td>
                    <td className="num">{c.sqls.toLocaleString()}</td>
                    <td className="num up">{window.RD.fmtMoneyShort(c.oppsAmt)}</td>
                    <td className="num up">{window.RD.fmtMoneyShort(c.wonAmt)}</td>
                    <td className={"num " + (c.pipelineRatio >= 5 ? "up" : c.pipelineRatio >= 3 ? "fl" : "dn")}>
                      {probl && <span className="problem-dot"></span>}
                      {c.pipelineRatio}×
                    </td>
                    <td className="num">{window.RD.fmtMoney(c.cac)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---------- RENEWALS: at-risk book ---------------------------------------
function RenewalsPage() {
  const { openPopout } = useApp();
  const rs = [...window.RD.RENEWALS].filter(r => r.status !== "Closed").sort((a,b) => b.churnSig - a.churnSig);
  const arrAtRisk = rs.filter(r => r.churnSig > 65).reduce((s,r)=>s+r.arr,0);
  const totArr = rs.reduce((s,r)=>s+r.arr,0);

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(5,1fr)"}}>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}><div className="k">Open Renewals <span className="kpi-drill-chev">↗</span></div><div className="v">{rs.length}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}><div className="k">ARR Up <span className="kpi-drill-chev">↗</span></div><div className="v">{window.RD.fmtMoneyShort(totArr)}</div></div>
        <div className={"kpi-cell problem"} data-hub-focus="at-risk" onClick={() => openPopout({kind:"drill", preset:"arrAtRisk"})} style={{cursor:"pointer"}}><div className="k">At Risk <span className="problem-dot"></span> <span className="kpi-drill-chev">↗</span></div><div className="v dn" data-hub-focus="churn">{rs.filter(r => r.churnSig > 65).length}</div></div>
        <div className="kpi-cell problem" data-hub-focus="arr-risk" onClick={() => openPopout({kind:"drill", preset:"arrAtRisk"})} style={{cursor:"pointer"}}><div className="k">ARR At Risk <span className="problem-dot"></span> <span className="kpi-drill-chev">↗</span></div><div className="v dn">{window.RD.fmtMoneyShort(arrAtRisk)}</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}><div className="k">On Track <span className="kpi-drill-chev">↗</span></div><div className="v up">{rs.filter(r => r.status === "On Track").length}</div></div>
      </div>
      <Tape label="RNW TAPE"/>

      <div className="dash-grid" style={{gridTemplateColumns:"1fr 1fr", padding:"8px 8px 0"}}>
        <div className="dash-card">
          <div className="dash-card-h"><span>RENEWAL HEALTH RINGS</span><span className="dim">churn signal bands</span></div>
          <div style={{display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:8, padding:"6px 0"}}>
            <MiniRing pct={rs.filter(r => r.churnSig <= 30).length / rs.length} label="HEALTHY" sub="sig ≤30" color="var(--green)" size={72}/>
            <MiniRing pct={rs.filter(r => r.churnSig > 30 && r.churnSig <= 65).length / rs.length} label="WATCH" sub="sig 31-65" color="var(--yellow)" size={72}/>
            <MiniRing pct={rs.filter(r => r.churnSig > 65).length / rs.length} label="AT RISK" sub="sig >65" color="var(--red)" size={72}/>
          </div>
          <div style={{marginTop:6, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)"}}>
            <b className="dn mono-num">{window.RD.fmtMoneyShort(arrAtRisk)}</b> ARR concentrated in <b>{rs.filter(r => r.churnSig > 65).length}</b> at-risk accounts · GRR target <b>92%</b>
          </div>
        </div>
        <div className="dash-card">
          <div className="dash-card-h"><span>ARR FLOW · OPENING → ENDING</span><span className="dim">$M</span></div>
          <Waterfall wf={{
            opening: totArr,
            added:   rs.filter(r => r.usageDelta > 0.05).reduce((s,r) => s + r.arr*0.08, 0),
            pulled:  rs.filter(r => r.status === "On Track").reduce((s,r) => s + r.arr*0.04, 0),
            slipped: rs.filter(r => r.churnSig > 30 && r.churnSig <= 65).reduce((s,r) => s + r.arr*0.10, 0),
            removed: arrAtRisk * 0.35,
            ending:  totArr * 1.04
          }}/>
        </div>
      </div>

      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>RENEWAL BOOK · SORTED BY CHURN SIGNAL</span></div>
        <div style={{overflow:"auto"}}>
          <table className="book-table">
            <thead><tr>
              <th>Sig</th><th>Status</th><th>Account</th><th>Seg</th>
              <th style={{textAlign:"right"}}>ARR</th>
              <th>Renewal</th><th>CSM</th><th>Usage Δ</th><th>NPS</th>
              <th style={{textAlign:"right"}}>Tickets</th><th>Flags</th>
            </tr></thead>
            <tbody>
              {rs.map(r => {
                const probl = r.churnSig > 65;
                return (
                  <tr key={r.id} onClick={() => openPopout({kind:"renewal", id:r.id})}
                      className={probl ? "problem-row" : ""}>
                    <td className="num"><b style={{color: r.churnSig > 65 ? "var(--red)" : r.churnSig > 30 ? "var(--yellow)" : "var(--green)"}}>{probl && <span className="problem-dot"></span>}{r.churnSig}</b></td>
                    <td><span className={"tag " + (r.status === "At Risk" ? "c" : r.status === "Watch" ? "w" : "n")}>{r.status}</span></td>
                    <td><b>{r.account}</b></td>
                    <td className="dim">{r.segment}</td>
                    <td className="num">{window.RD.fmtMoney(r.arr)}</td>
                    <td className="dim mono-num">{r.renewalDate}</td>
                    <td className="dim">{r.csm}</td>
                    <td className={r.usageDelta < -0.1 ? "dn" : r.usageDelta > 0.05 ? "up" : "dim"}>
                      {r.usageDelta > 0 ? "+" : ""}{Math.round(r.usageDelta*100)}%
                    </td>
                    <td>{r.npsTrend}</td>
                    <td className={"num " + (r.supportTickets > 12 ? "fl" : "dim")}>{r.supportTickets}</td>
                    <td className="muted" style={{fontSize:10, whiteSpace:"normal", maxWidth:280}}>{r.flags.slice(0,2).join(" · ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---------- DASH: high-level overview ------------------------------------
function DashPage() {
  const { setRoute, openPopout, tweaks } = useApp();
  const pz = window.RD.problemZones;
  const stages = window.RD.stageBalance;
  const maxAmt = Math.max(...stages.map(s => s.amount));

  // ARR heatmap by segment×region
  const heatData = useMemo(() => {
    const out = {};
    window.RD.REGIONS.filter((r,i,a) => a.indexOf(r) === i).forEach(reg => {
      out[reg] = {};
      ["ENT","MM","SMB"].forEach(seg => {
        out[reg][seg] = window.RD.ACCOUNTS.filter(a => a.region === reg && a.segment === seg).reduce((s,a)=>s+a.arr,0);
      });
    });
    return out;
  }, []);
  const regions = Object.keys(heatData);
  const heatMax = Math.max(...regions.flatMap(r => Object.values(heatData[r])));

  // Forecast rings — Pipeline / Best / Commit / Closed
  const fcst = useMemo(() => {
    const TARGET = 13_500_000;
    // Scale down — sum across all open deals is huge; weight by probability
    const closed = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) * 0.18;
    const commit = window.RD.DEALS.filter(d => d.forecast === "Commit" && !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0) * 0.32;
    const best = window.RD.DEALS.filter(d => d.forecast === "Best Case" && !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0) * 0.18;
    const pipe = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed")).reduce((s,d) => s+d.amount, 0);
    return { closed: Math.round(closed), commit: Math.round(commit), best: Math.round(best), pipe, target: TARGET };
  }, []);

  // Waterfall — current Q dynamics: opening pipe → +adds, +pulled in, +increased, −decreased, −slipped, −removed, −won (out), −lost → ending
  const wf = useMemo(() => {
    const total = stages.reduce((s,x) => s+x.amount, 0);
    const added = stages.reduce((s,x) => s+x.added, 0);
    const removed = stages.reduce((s,x) => s+x.removed, 0);
    const slipped = stages.reduce((s,x) => s+x.slipped, 0);
    const pulled = stages.reduce((s,x) => s+x.pulledIn, 0);
    // synthetic — won + lost + amount changes this Q
    const won = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) * 0.22;
    const lost = window.RD.DEALS.filter(d => d.stage === "Closed Lost").reduce((s,d) => s+d.amount, 0) * 0.30;
    const increased = total * 0.06;
    const decreased = total * 0.04;
    const opening = total - added - pulled - increased + decreased + removed + slipped + won + lost;
    return { opening, added, pulled, increased, decreased, slipped, removed, won, lost, ending: total };
  }, [stages]);

  // Funnel — count of deals at each stage including won/lost
  const funnel = useMemo(() => {
    const order = ["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won"];
    const all = window.RD.DEALS;
    const counts = order.map(stage => {
      // cumulative — anything that's at this stage or further along
      const idx = window.RD.STAGES.indexOf(stage);
      return all.filter(d => {
        const di = window.RD.STAGES.indexOf(d.stage);
        return di >= idx && d.stage !== "Closed Lost";
      }).length;
    });
    const top = counts[0] || 1;
    return order.map((stage, i) => ({
      stage, count: counts[i],
      pct: counts[i] / top,
      conv: i === 0 ? 1 : counts[i] / (counts[i-1] || 1)
    }));
  }, []);

  return (
    <>
      {window.TeamPulse && <window.TeamPulse />}
      <div className="kpi-strip" data-tour="dash-kpis">
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}>
          <div className="k">Pipeline <span className="kpi-drill-chev">↗</span></div>
          <KpiSub>All open deals — your working number for the quarter</KpiSub>
          <div className="v">$48.2M</div><div className="d up">▲ 6.3% · Cov 3.7×</div>
        </div>
        <div className="kpi-cell kpi-drill" data-hub-focus="commit" onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}>
          <div className="k">Commit <span className="kpi-drill-chev">↗</span></div>
          <KpiSub>Deals the team will stand behind on the forecast call</KpiSub>
          <div className="v">$11.4M</div><div className="d dn">▼ −$420K</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"bestCase"})}>
          <div className="k">Best Case <span className="kpi-drill-chev">↗</span></div>
          <div className="v">$13.8M</div><div className="d up">▲ +$210K</div>
        </div>
        <div className="kpi-cell"><div className="k">Target</div><div className="v">$13.5M</div><div className="d fl">— hold</div></div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>
          <div className="k">Win Rate <span className="kpi-drill-chev">↗</span></div>
          <div className="v">27.4%</div><div className="d up">▲ +1.1pt</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"thisQuarter"})}>
          <div className="k">Cycle <span className="kpi-drill-chev">↗</span></div>
          <div className="v">62 d</div><div className="d dn">▼ +4d</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"whales"})}>
          <div className="k">Avg Deal <span className="kpi-drill-chev">↗</span></div>
          <div className="v">$124K</div><div className="d up">▲ +$8K</div>
        </div>
        <div className={"kpi-cell" + (pz.stalled + pz.churnRisk > 8 ? " problem" : "")}
             onClick={() => openPopout({kind:"problem", zone:"stalled"})}
             style={{cursor:"pointer"}} data-hub-focus="stalled">
          <div className="k">Problem Zones {pz.stalled+pz.churnRisk > 8 && <span className="problem-dot"></span>}</div>
          <div className={"v " + (pz.stalled+pz.churnRisk > 8 ? "dn" : "fl")}>{pz.stalled + pz.churnRisk + pz.coldReps + pz.lowROICampaigns}</div>
          <div className="d dim" data-hub-focus="cold-reps">stalled+churn+cold</div>
        </div>
      </div>
      <Tape/>

      <BookingsPace/>

      {tweaks.featPipelineFocus !== false && <window.PipelineFocusGauge/>}

      <div className="dash-grid">
        {/* Row 1 */}
        <div className="dash-card">
          <div className="dash-card-h">
            <span>STAGE BALANCE</span>
            <span className="dim" style={{cursor:"pointer", fontWeight:500}} onClick={() => setRoute("deals")}>VIEW DEALS →</span>
          </div>
          {stages.map(s => (
            <div key={s.stage} className="bar-row drillable"
                 onClick={() => openPopout({kind:"drill", spec: window.DRILLS.byStage(s.stage)})}
                 title={"drill → " + s.stage}>
              <span className="bar-label">{s.stage}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{width: (s.amount / maxAmt * 100) + "%"}}></div>
              </div>
              <span className="bar-num">{window.RD.fmtMoneyShort(s.amount)} <span className="dim">({s.count})</span></span>
            </div>
          ))}
        </div>

        <div className="dash-card">
          <div className="dash-card-h">
            <span>FORECAST RINGS · Q ATTAINMENT</span>
            <span className="dim" style={{cursor:"pointer", fontWeight:500}} onClick={() => setRoute("forecast")}>FORECAST →</span>
          </div>
          <div className="rings-row">
            <Ring label="Closed" value={fcst.closed} target={fcst.target} color="var(--green)" drill="wonQ"/>
            <Ring label="+Commit" value={fcst.closed + fcst.commit} target={fcst.target} color="var(--accent)" drill="commitDeals"/>
            <Ring label="+Best" value={fcst.closed + fcst.commit + fcst.best} target={fcst.target} color="var(--yellow)" drill="bestCase"/>
            <Ring label="Pipe Cov" value={fcst.pipe} target={fcst.target * 3} color="var(--blue)" suffix="×" displayOverride={(fcst.pipe / fcst.target).toFixed(1) + "×"} drill="openPipe"/>
          </div>
          <div style={{marginTop:14, paddingTop:10, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)", lineHeight:1.55}}>
            Target <b className="mono-num">{window.RD.fmtMoneyShort(fcst.target)}</b> · Closed+Commit at <b className={"mono-num " + (fcst.closed+fcst.commit >= fcst.target ? "up" : "fl")}>{Math.round((fcst.closed+fcst.commit)/fcst.target*100)}%</b>.
            {" Gap "}<b className={"mono-num " + (fcst.target - (fcst.closed+fcst.commit) > 0 ? "dn" : "up")}>{window.RD.fmtMoneyShort(Math.max(0, fcst.target - (fcst.closed+fcst.commit)))}</b>
            {" coverable from "}<b className="mono-num">{window.RD.fmtMoneyShort(fcst.best)}</b> best case.
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-h">
            <span>ARR HEATMAP · SEG × REGION</span>
            <span className="dim" style={{cursor:"pointer", fontWeight:500}} onClick={() => setRoute("accounts")}>VIEW BOOK →</span>
          </div>
          <div className="heatmap" style={{gridTemplateColumns:"60px repeat(" + regions.length + ", 1fr)"}}>
            <div></div>
            {regions.map(r => <div key={r} style={{fontSize:9, color:"var(--dim)", textAlign:"center", padding:"4px 0"}}>{r}</div>)}
            {["ENT","MM","SMB"].map(seg => (
              <React.Fragment key={seg}>
                <div style={{fontSize:9, color:"var(--dim)", display:"flex", alignItems:"center", padding:"0 4px"}}>{seg}</div>
                {regions.map(r => {
                  const v = heatData[r][seg];
                  const w = v / heatMax;
                  return (
                    <div key={r+seg} className="heat-cell drillable"
                         onClick={() => openPopout({kind:"drill", spec: window.DRILLS.bySegRegion(seg, r)})}
                         title={seg + " · " + r + " · " + window.RD.fmtMoneyShort(v)}
                         style={{opacity: 0.25 + w * 0.75}}>
                      {window.RD.fmtMoneyShort(v)}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Row 2 */}
        <div className="dash-card">
          <div className="dash-card-h"><span>PIPELINE WATERFALL · Q-OVER-Q</span><span className="dim">$M</span></div>
          <Waterfall wf={wf}/>
        </div>

        <div className="dash-card">
          <div className="dash-card-h"><span>LIFECYCLE YIELD · CONCENTRIC</span><span className="dim">% of top of funnel</span></div>
          <ConcentricRings
            totalLabel="MQL TOTAL"
            totalValue={"14.8K"}
            stages={[
              { stage:"DEMAND",  color:"var(--b1)", pctOfTop:1.00,    count:14820, delta:"▲ 12.4%", deltaTone:"up" },
              { stage:"SAL",     color:"var(--b2)", pctOfTop:0.124,   count:1840,  delta:"▲ +0.6pt", deltaTone:"up" },
              { stage:"SQL",     color:"var(--b3)", pctOfTop:0.047,   count:699,   delta:"▼ −1.2pt", deltaTone:"dn", drill: window.DRILLS && window.DRILLS.byStage("SQL") },
              { stage:"COMMIT",  color:"var(--b4)", pctOfTop:0.014,   count:208,   delta:"▲ +0.8pt", deltaTone:"up", drill: window.DRILLS && window.DRILLS.commitDeals() },
              { stage:"WON",     color:"var(--b5)", pctOfTop:0.0046,  count:68,    delta:"▼ −4.1pt", deltaTone:"dn", drill: window.DRILLS && window.DRILLS.wonQ() }
            ]}/>
          <div style={{marginTop:8, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)"}}>
            End-to-end yield <b className="amber mono-num">0.46%</b> · benchmark <b className="mono-num">0.38%</b>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-h"><span>PROBLEM ZONES</span><span className="dim">click to drill</span></div>
          <ProblemZone label="Stalled deals" count={pz.stalled} sub="risk score > 70 · open" onClick={() => openPopout({kind:"problem", zone:"stalled"})}/>
          <ProblemZone label="Slipped from prior Q" count={pz.slipped} sub="open, slipped flag set" onClick={() => openPopout({kind:"problem", zone:"slipped"})}/>
          <ProblemZone label="Churn-risk renewals" count={pz.churnRisk} sub="churn-sig > 65 · open" onClick={() => openPopout({kind:"problem", zone:"churnRisk"})}/>
          <ProblemZone label="Cold reps" count={pz.coldReps} sub="ramped, attainment < 55%" onClick={() => openPopout({kind:"problem", zone:"coldReps"})}/>
          <ProblemZone label="Low-ROI campaigns" count={pz.lowROICampaigns} sub="active, pipe ratio < 3×" onClick={() => openPopout({kind:"problem", zone:"lowROICampaigns"})}/>
        </div>

        {/* Row 3 — full bleed */}
        <div className="dash-card span-3">
          <div className="dash-card-h"><span>TOP 10 OPEN BY AMOUNT</span><span className="dim" style={{cursor:"pointer", fontWeight:500}} onClick={() => setRoute("deals")}>VIEW ALL →</span></div>
          <table>
            <thead><tr><th>Account</th><th>Stage</th><th>Owner</th><th style={{textAlign:"right"}}>Amount</th><th>Close</th><th style={{textAlign:"right"}}>Risk</th></tr></thead>
            <tbody>
              {[...window.RD.DEALS].filter(d=>!d.stage.startsWith("Closed")).sort((a,b)=>b.amount-a.amount).slice(0,10).map(d => (
                <tr key={d.id} onClick={() => openPopout({kind:"deal", id:d.id})}>
                  <td><b>{d.account}</b></td>
                  <td><StageTag stage={d.stage}/></td>
                  <td className="dim">{d.owner}</td>
                  <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                  <td className="dim mono-num">{d.closeDate}</td>
                  <td className="num"><RiskCell score={d.riskScore}/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---- Ring chart ---------------------------------------------------------
function Ring({ label, value, target, color, suffix, displayOverride, drill }) {
  const { openPopout } = useApp();
  const pct = value / target;
  const overachieve = pct > 1.0;
  const cappedPct = Math.min(1, pct);
  const r = 30, c = 2 * Math.PI * r;
  const dash = c * cappedPct;
  const overshoot = overachieve ? c * Math.min(0.5, pct - 1) : 0;
  const display = displayOverride || window.RD.fmtMoneyShort(value);
  const onClick = drill ? () => openPopout({kind:"drill", ...(typeof drill === "string" ? {preset: drill} : {spec: drill})}) : undefined;
  const overColor = "var(--ring-over, #7DFF9E)";
  return (
    <div className={"ring-cell" + (drill ? " drillable" : "") + (overachieve ? " ring-over" : "")} onClick={onClick} title={drill ? "click to drill" : undefined}>
      <div className="ring-l">{label}{drill && <span className="kpi-drill-chev" style={{opacity:.6}}> ↗</span>}</div>
      <svg width="78" height="78" viewBox="0 0 78 78">
        <circle cx="39" cy="39" r={r} fill="none" stroke="var(--hair-2)" strokeWidth="6"/>
        {/* base progress */}
        <circle cx="39" cy="39" r={r} fill="none" stroke={overachieve ? overColor : color} strokeWidth="6"
                strokeDasharray={dash + " " + c}
                transform="rotate(-90 39 39)"
                strokeLinecap="butt"/>
        {/* overachievement extra arc (outside) — drawn as second ring */}
        {overachieve && (
          <circle cx="39" cy="39" r={r+5} fill="none" stroke={overColor} strokeWidth="2"
                  strokeDasharray={overshoot + " " + (2*Math.PI*(r+5))}
                  transform="rotate(-90 39 39)"
                  strokeLinecap="butt" opacity=".85"/>
        )}
        <text x="39" y="44" textAnchor="middle" fontSize="13" fontWeight="800" fill={overachieve ? overColor : "var(--text)"} fontFamily="JetBrains Mono, monospace">
          {Math.round(pct*100)}%
        </text>
      </svg>
      <div className="ring-v">{display}{overachieve && <span style={{marginLeft:4, color: overColor, fontSize:9}}>▲</span>}</div>
    </div>
  );
}

// ---- Waterfall ---------------------------------------------------------
function Waterfall({ wf }) {
  const { openPopout } = useApp();
  const max = Math.max(wf.opening, wf.ending) * 1.15;
  const bars = [];
  let cursor = wf.opening;
  bars.push({ label:"Opening", val: wf.opening, start: 0, end: wf.opening, kind:"base", drill: "openPipe" });

  bars.push({ label:"+ Added", val: wf.added, start: cursor, end: cursor + wf.added, kind:"add", drill: "openPipe" });
  cursor += wf.added;
  bars.push({ label:"+ Pulled in", val: wf.pulled, start: cursor, end: cursor + wf.pulled, kind:"pull", drill: "thisQuarter" });
  cursor += wf.pulled;
  if (wf.increased) {
    bars.push({ label:"+ Increased", val: wf.increased, start: cursor, end: cursor + wf.increased, kind:"inc", drill: "openPipe" });
    cursor += wf.increased;
  }
  if (wf.decreased) {
    bars.push({ label:"− Decreased", val: -wf.decreased, start: cursor - wf.decreased, end: cursor, kind:"dec", drill: "openPipe" });
    cursor -= wf.decreased;
  }
  bars.push({ label:"− Slipped", val: -wf.slipped, start: cursor - wf.slipped, end: cursor, kind:"slp", drill: "slipped" });
  cursor -= wf.slipped;
  if (wf.won) {
    bars.push({ label:"− Won (out)", val: -wf.won, start: cursor - wf.won, end: cursor, kind:"won", drill: "wonQ" });
    cursor -= wf.won;
  }
  if (wf.lost) {
    bars.push({ label:"− Lost", val: -wf.lost, start: cursor - wf.lost, end: cursor, kind:"lost", drill: "lostQ" });
    cursor -= wf.lost;
  }
  bars.push({ label:"− Removed", val: -wf.removed, start: cursor - wf.removed, end: cursor, kind:"rem", drill: "lostQ" });
  cursor -= wf.removed;
  bars.push({ label:"Ending", val: wf.ending, start: 0, end: wf.ending, kind:"base", drill: "openPipe" });

  return (
    <div className="waterfall">
      {bars.map((b, i) => {
        const left = (b.start / max) * 100;
        const width = ((b.end - b.start) / max) * 100;
        const positive = b.val >= 0;
        return (
          <div key={i} className={"wf-row" + (b.drill ? " drillable" : "")}
               onClick={b.drill ? () => openPopout({kind:"drill", preset: b.drill}) : undefined}
               title={b.drill ? "click to see " + b.label.toLowerCase() + " deals" : undefined}>
            <span className="wf-l">{b.label}{b.drill && <span className="drill-chev-strong">↗</span>}</span>
            <div className="wf-track">
              <div className={"wf-bar " + (b.kind === "base" ? "wf-base" : b.kind)}
                   style={{left: left + "%", width: Math.max(0.5, width) + "%"}}>
              </div>
            </div>
            <span className={"wf-v " + (b.kind === "rem" || b.kind === "slp" || b.kind === "dec" || b.kind === "lost" ? "dn" : b.kind === "add" || b.kind === "pull" || b.kind === "inc" || b.kind === "won" ? "up" : "")}>
              {positive ? "" : "−"}{window.RD.fmtMoneyShort(Math.abs(b.val))}
            </span>
          </div>
        );
      })}
      <div className="wf-legend">
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}>
          <span className="wf-leg-sw" style={{background:"var(--green)"}}></span>added <span className="drill-chev-strong">↗</span>
        </span>
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"thisQuarter"})}>
          <span className="wf-leg-sw" style={{background:"var(--accent)"}}></span>pulled <span className="drill-chev-strong">↗</span>
        </span>
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}>
          <span className="wf-leg-sw" style={{background:"var(--b3)"}}></span>incr <span className="drill-chev-strong">↗</span>
        </span>
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"slipped"})}>
          <span className="wf-leg-sw" style={{background:"var(--yellow)"}}></span>slipped <span className="drill-chev-strong">↗</span>
        </span>
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>
          <span className="wf-leg-sw" style={{background:"var(--b5)"}}></span>won <span className="drill-chev-strong">↗</span>
        </span>
        <span className="wf-leg-item drillable" onClick={() => openPopout({kind:"drill", preset:"lostQ"})}>
          <span className="wf-leg-sw" style={{background:"var(--red)"}}></span>lost <span className="drill-chev-strong">↗</span>
        </span>
      </div>
    </div>
  );
}

// ---- Funnel ------------------------------------------------------------
function Funnel({ data }) {
  return (
    <div className="funnel">
      {data.map((r, i) => (
        <div key={r.stage} className={"funnel-row" + (r.stage === "Closed Won" ? " won" : "")}>
          <span className="fn-l">{r.stage}</span>
          <div className="funnel-bar-wrap">
            <div className="funnel-bar" style={{width: (10 + r.pct * 90) + "%", background: r.stage === "Closed Won" ? "var(--green)" : "var(--accent)"}}>
              {r.count}
            </div>
          </div>
          <span className="fn-v">{i === 0 ? "—" : Math.round(r.conv*100) + "%"}</span>
        </div>
      ))}
    </div>
  );
}

function ProblemZone({ label, count, sub, onClick }) {
  const isProb = count > 0;
  return (
    <div onClick={onClick} style={{
      padding:"10px 12px",
      borderBottom:"1px solid var(--hair)",
      display:"flex", alignItems:"center", gap:12,
      cursor:"pointer",
      background: isProb ? "rgba(255,107,107,.04)" : "transparent",
      boxShadow: isProb ? "inset 3px 0 0 var(--red)" : undefined
    }}>
      {isProb && <span className="problem-dot"></span>}
      <div style={{flex:1}}>
        <div style={{fontSize:11, fontWeight:700, color: isProb ? "var(--red)" : "var(--text)"}}>{label}</div>
        <div style={{fontSize:10, color:"var(--dim)"}}>{sub}</div>
      </div>
      <div style={{fontSize:18, fontWeight:800, fontVariantNumeric:"tabular-nums", color: isProb ? "var(--red)" : "var(--text)"}}>{count}</div>
    </div>
  );
}

// ---- Concentric Rings (lifecycle yield) ---------------------------------
function ConcentricRings({ stages, totalLabel, totalValue }) {
  const { openPopout } = useApp();
  // stages: [{stage, color, pctOfTop, count, delta, drill?}]  pctOfTop = 0..1
  const radii = [100, 82, 64, 46, 28];
  return (
    <div className="crings-wrap">
      <svg className="crings-svg" width="240" height="240" viewBox="-120 -120 240 240">
        <g fill="none" stroke="var(--hair)" strokeWidth="14">
          {radii.map(r => <circle key={"bg"+r} r={r}/>)}
        </g>
        <g fill="none" strokeWidth="14" strokeLinecap="butt" transform="rotate(-90)">
          {stages.slice(0,5).map((s, i) => {
            const r = radii[i];
            const c = 2 * Math.PI * r;
            const dash = c * Math.min(1, s.pctOfTop);
            return (
              <circle key={s.stage} r={r} stroke={s.color}
                      strokeDasharray={dash + " " + c} opacity=".88"/>
            );
          })}
        </g>
        {/* invisible click rings on top — accept clicks on each ring */}
        <g fill="none" strokeWidth="18" stroke="transparent" style={{cursor:"pointer"}}>
          {stages.slice(0,5).map((s, i) => {
            const r = radii[i];
            return (
              <circle key={"hit"+s.stage} r={r}
                      onClick={(e) => { e.stopPropagation(); if (s.drill) openPopout({kind:"drill", spec: s.drill}); }}>
                <title>{s.stage} · {Math.round(s.pctOfTop*100*10)/10}% · {s.count.toLocaleString()}</title>
              </circle>
            );
          })}
        </g>
        <text y="-2" textAnchor="middle" fill="var(--text)" fontFamily="Inter" fontSize="13" fontWeight="800" style={{pointerEvents:"none"}}>{totalValue}</text>
        <text y="14" textAnchor="middle" fill="var(--muted)" fontFamily="JetBrains Mono, monospace" fontSize="9" letterSpacing=".1em" style={{pointerEvents:"none"}}>{totalLabel}</text>
      </svg>
      <div className="crings-legend">
        <div className="crings-legend-row" style={{borderBottom:"1px solid var(--hair-2)", padding:"3px 0 5px"}}>
          <span></span>
          <span className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700}}>STAGE</span>
          <span className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700, textAlign:"right"}}>OF TOP</span>
          <span className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700, textAlign:"right"}}>COUNT</span>
          <span className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700, textAlign:"right"}}>Δ</span>
        </div>
        {stages.map(s => (
          <div key={s.stage} className={"crings-legend-row" + (s.drill ? " drillable" : "")}
               onClick={s.drill ? () => openPopout({kind:"drill", spec: s.drill}) : undefined}>
            <span className="crings-sw" style={{background:s.color, opacity:.88}}></span>
            <span className="crings-stage">{s.stage}{s.drill && <span className="drill-chev-strong">↗</span>}</span>
            <span className="crings-pct" style={{textAlign:"right"}}>{(s.pctOfTop*100).toFixed(s.pctOfTop < 0.05 ? 2 : 1)}%</span>
            <span className="crings-count" style={{textAlign:"right"}}>{s.count.toLocaleString()}</span>
            <span className={"crings-delta " + (s.deltaTone||"dim")} style={{textAlign:"right"}}>{s.delta || "—"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- Mini concentric ring (single stat) --------------------------------
function MiniRing({ pct, label, sub, color = "var(--accent)", size = 64 }) {
  const r = size/2 - 5;
  const c = 2 * Math.PI * r;
  const dash = c * Math.min(1, pct);
  return (
    <div className="cring-mini">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--hair-2)" strokeWidth="5"/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="5"
                strokeDasharray={dash + " " + c}
                transform={`rotate(-90 ${size/2} ${size/2})`}/>
        <text x={size/2} y={size/2 + 4} textAnchor="middle" fontSize="11" fontWeight="800"
              fill="var(--text)" fontFamily="JetBrains Mono, monospace">
          {Math.round(pct*100)}%
        </text>
      </svg>
      {label && <div className="cring-mini-l">{label}</div>}
      {sub && <div style={{fontSize:9, color:"var(--muted)"}}>{sub}</div>}
    </div>
  );
}

// ---- Bullet bar (attainment vs target) ---------------------------------
function BulletBar({ name, value, target, max, color, drill }) {
  const { openPopout } = useApp();
  const tone = value >= target ? "var(--green)" : value >= target*0.55 ? "var(--yellow)" : "var(--red)";
  const fill = Math.min(100, (value/max)*100);
  const tgtPos = Math.min(100, (target/max)*100);
  const pct = Math.round((value/target)*100);
  const onClick = drill ? () => openPopout({kind:"drill", ...(typeof drill === "string" ? {preset: drill} : {spec: drill})}) : undefined;
  return (
    <div className={"bullet-row" + (drill ? " drillable" : "")} onClick={onClick}>
      <span className="bullet-name">{name}{drill && <span className="kpi-drill-chev" style={{marginLeft:4, opacity:.5}}>↗</span>}</span>
      <div className="bullet-track">
        <div className="bullet-fill" style={{width: fill + "%", background: color || tone}}></div>
        <div className="bullet-target" style={{left: tgtPos + "%"}}></div>
      </div>
      <span className="bullet-pct" style={{color: tone}}>{pct}%</span>
      <span className="bullet-num">{window.RD.fmtMoneyShort(value)}/{window.RD.fmtMoneyShort(target)}</span>
    </div>
  );
}

// ---- Forecast Accuracy strip (8-week history) ---------------------------
function ForecastAccuracyStrip() {
  const { openPopout } = useApp();
  // Deterministic synth: 8 prior weekly forecast snapshots → actual at Q-end
  const target = 13_500_000;
  const actualNow = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0);
  const weeks = useMemo(() => {
    const out = [];
    let seed = 42;
    const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed/233280; };
    // Synthesize 8 prior quarters' commit-called vs actual booked
    const quarters = ["Q4'24","Q1'25","Q2'25","Q3'25","Q4'25","Q1'26","Q2'26 (mid)","Q2'26 (now)"];
    let priorActual = 11_200_000;
    quarters.forEach((q, i) => {
      const commit = priorActual * (0.85 + r()*0.18);
      const best = commit * (1.18 + r()*0.18);
      const actual = i === quarters.length - 1
        ? actualNow * 1.6  // current Q projection
        : commit * (0.92 + r()*0.18);
      const acc = Math.min(1.4, actual / commit);
      out.push({ q, commit, best, actual, acc, target: priorActual * 1.04 });
      priorActual = actual;
    });
    return out;
  }, []);

  const avgAcc = weeks.slice(0, -1).reduce((s,w) => s+w.acc, 0) / (weeks.length - 1);

  // Drill: list of recent wins
  return (
    <div className="fcst-acc">
      <div className="fcst-acc-h">
        <div>
          <div className="fcst-acc-eyebrow">FORECAST ACCURACY · CALLED vs BOOKED</div>
          <div className="fcst-acc-title">Last 7 quarters · avg call-to-actual {Math.round(avgAcc*100)}%</div>
        </div>
        <div className="fcst-acc-summary">
          <span className="kpi-cell" style={{borderRight:"none", padding:"0 14px"}}>
            <div className="k">Trend</div>
            <div className={"v " + (avgAcc >= 0.95 ? "up" : avgAcc >= 0.85 ? "fl" : "dn")}>{Math.round(avgAcc*100)}%</div>
          </span>
          <span className="btn primary" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>VIEW WINS ↗</span>
        </div>
      </div>
      <div className="fcst-acc-rows">
        {weeks.map((w, i) => {
          const isCurrent = i === weeks.length - 1;
          const maxBar = w.best * 1.05;
          const cPct = (w.commit/maxBar)*100;
          const bPct = (w.best/maxBar)*100;
          const aPct = (w.actual/maxBar)*100;
          const tone = w.acc >= 0.98 ? "up" : w.acc >= 0.85 ? "fl" : "dn";
          return (
            <div key={w.q} className={"fcst-acc-row" + (isCurrent ? " fcst-acc-now" : "")}>
              <span className="fcst-acc-q">{w.q}{isCurrent && <span className="amber" style={{marginLeft:6, fontSize:9}}>LIVE</span>}</span>
              <div className="fcst-acc-bar">
                <div className="fcst-acc-best" style={{width: bPct + "%"}}></div>
                <div className="fcst-acc-commit" style={{width: cPct + "%"}}></div>
                <div className="fcst-acc-actual" style={{width: aPct + "%"}}></div>
                <div className="fcst-acc-target" style={{left: ((w.target||target)/maxBar)*100 + "%"}}></div>
              </div>
              <span className="fcst-acc-call mono-num">{window.RD.fmtMoneyShort(w.commit)}</span>
              <span className={"fcst-acc-act mono-num " + (isCurrent ? "amber" : "")}>{window.RD.fmtMoneyShort(w.actual)}</span>
              <span className={"fcst-acc-pct mono-num " + tone}>{Math.round(w.acc*100)}%</span>
            </div>
          );
        })}
      </div>
      <div className="fcst-acc-legend">
        <span><span className="lg-sw" style={{background:"var(--accent)"}}></span>Commit Called</span>
        <span><span className="lg-sw" style={{background:"rgba(255,219,128,.35)"}}></span>Best Case</span>
        <span><span className="lg-sw" style={{background:"var(--green)"}}></span>Actual Booked</span>
        <span><span className="lg-sw" style={{background:"var(--text)", width:2}}></span>Target</span>
      </div>
    </div>
  );
}

// ---- Bookings Pace (for Dash) -------------------------------------------
function BookingsPace() {
  const { openPopout } = useApp();
  // Q2 2026: Apr 1 - Jun 30. Today is May 14
  const QSTART = new Date(2026, 3, 1);
  const QEND = new Date(2026, 5, 30);
  const today = new Date(2026, 4, 14);
  const daysIn = Math.round((today - QSTART) / 86400000);
  const daysLeft = Math.round((QEND - today) / 86400000);
  const totalDays = daysIn + daysLeft;

  const TARGET = 13_500_000;
  const booked = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) * 0.18;
  const onPace = TARGET * (daysIn / totalDays);
  const dailyToDate = booked / daysIn;
  const dailyNeeded = (TARGET - booked) / daysLeft;
  const dailyTrend = dailyNeeded / dailyToDate;
  const status = booked >= onPace ? "ahead" : booked >= onPace*0.85 ? "tracking" : "behind";

  return (
    <div className="bookings-pace">
      <div className="bp-h">
        <div>
          <div className="bp-eyebrow">BOOKINGS PACE · Q2 2026</div>
          <div className="bp-title">Day <b className="amber">{daysIn}</b> of {totalDays} · <b className="amber">{daysLeft}d</b> left</div>
        </div>
        <div className={"bp-status bp-" + status}>
          {status === "ahead" ? "▲ AHEAD" : status === "tracking" ? "— TRACKING" : "▼ BEHIND"}
        </div>
      </div>
      <div className="bp-grid">
        <div className="bp-cell">
          <div className="bp-k">Booked</div>
          <div className="bp-v up">{window.RD.fmtMoneyShort(booked)}</div>
          <div className="bp-d dim">{Math.round(booked/TARGET*100)}% of target</div>
        </div>
        <div className="bp-cell">
          <div className="bp-k">On-Pace</div>
          <div className="bp-v">{window.RD.fmtMoneyShort(onPace)}</div>
          <div className={"bp-d " + (booked >= onPace ? "up" : "dn")}>
            {booked >= onPace ? "▲ +" : "▼ −"}{window.RD.fmtMoneyShort(Math.abs(booked - onPace))}
          </div>
        </div>
        <div className="bp-cell">
          <div className="bp-k">$ / day to-date</div>
          <div className="bp-v">{window.RD.fmtMoneyShort(dailyToDate)}</div>
          <div className="bp-d dim">avg over {daysIn}d</div>
        </div>
        <div className="bp-cell">
          <div className="bp-k">$ / day needed</div>
          <div className={"bp-v " + (dailyTrend > 1.4 ? "dn" : dailyTrend > 1.1 ? "fl" : "up")}>{window.RD.fmtMoneyShort(dailyNeeded)}</div>
          <div className={"bp-d " + (dailyTrend > 1.1 ? "dn" : "up")}>
            {dailyTrend >= 1 ? "▲" : "▼"} {Math.round((dailyTrend-1)*100)}% vs current
          </div>
        </div>
      </div>
      <div className="bp-bar">
        <div className="bp-bar-track">
          <div className="bp-bar-onpace" style={{left: 0, width: (onPace/TARGET)*100 + "%"}}></div>
          <div className="bp-bar-booked" style={{width: (booked/TARGET)*100 + "%"}}></div>
          <div className="bp-bar-target" style={{left: "100%"}}></div>
        </div>
        <div className="bp-bar-foot">
          <span><b className="up mono-num">{window.RD.fmtMoneyShort(booked)}</b> booked</span>
          <span className="dim">·</span>
          <span><b className="mono-num">{window.RD.fmtMoneyShort(onPace)}</b> on-pace</span>
          <span className="dim">·</span>
          <span><b className="amber mono-num">{window.RD.fmtMoneyShort(TARGET)}</b> target</span>
          <span style={{marginLeft:"auto"}}>
            <span className="btn primary" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>VIEW BOOKED ↗</span>
            <span className="btn" style={{marginLeft:6}} onClick={() => openPopout({kind:"drill", preset:"commitDeals"})}>WHAT'S LEFT TO CALL ↗</span>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------- LIFECYCLE shim ----------
function LifecycleShim() {
  return (
    <div style={{padding:30, textAlign:"center"}}>
      <div className="muted" style={{fontSize:12, marginBottom:14}}>Lifecycle / funnel page</div>
      <a href="lifecycle.html" className="btn primary">OPEN LIFECYCLE VIEW</a>
    </div>
  );
}

Object.assign(window, { ForecastPage, RepsPage, AccountsPage, CampaignsPage, RenewalsPage, DashPage, LifecycleShim, ConcentricRings, MiniRing, BulletBar, ForecastAccuracyStrip, BookingsPace });
