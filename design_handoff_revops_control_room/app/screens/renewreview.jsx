/* =========================================================================
   RENEWAL REVIEW — Q-by-Q renewal book, NRR/GRR, red flags, action queue
   ========================================================================= */

const { useState: useStateRR, useMemo: useMemoRR } = React;

function RenewalReviewPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [quarter, setQuarter] = useStateRR("Q2"); // currently visible
  const [subTab, setSubTab] = useStateRR("review");

  const quartersData = useMemoRR(() => {
    // Bucket renewals by offset → Q index from now (2026-05-14 anchor)
    // Q2'26 = 0..50d, Q3'26 = 51..140, Q4'26 = 141..230, Q1'27 = 231..320
    const bucket = (offset) => {
      if (offset < 0) return "PAST";
      if (offset <= 50) return "Q2";
      if (offset <= 140) return "Q3";
      if (offset <= 230) return "Q4";
      return "Q1+1";
    };
    const map = { "Q2":[], "Q3":[], "Q4":[], "Q1+1":[], "PAST":[] };
    window.RD.RENEWALS.forEach(r => map[bucket(r.offset)].push(r));
    return map;
  }, []);

  const current = quartersData[quarter] || [];
  const totalArr = current.reduce((s,r) => s+r.arr, 0);
  const atRisk = current.filter(r => r.churnSig > 65);
  const watch = current.filter(r => r.churnSig > 30 && r.churnSig <= 65);
  const onTrack = current.filter(r => r.churnSig <= 30);
  const arrAtRisk = atRisk.reduce((s,r) => s+r.arr, 0);
  const arrWatch = watch.reduce((s,r) => s+r.arr, 0);
  const arrOnTrack = onTrack.reduce((s,r) => s+r.arr, 0);

  // Synth: GRR = 91%, NRR = 108% baseline, adjust per quarter
  const grrBase = 0.91, nrrBase = 1.08;
  const grr = grrBase - (atRisk.length / Math.max(1, current.length)) * 0.05;
  const nrr = nrrBase + 0.04 * Math.random() * 0;  // deterministic

  // Synth: expansion potential — accounts where productCount < 4 in the renewal pool
  const expansionTargets = useMemoRR(() => {
    return current.filter(r => r.expansionAvail && r.churnSig <= 30).slice(0, 8);
  }, [current]);

  // Top red-flag accounts
  const topRedFlags = atRisk.slice().sort((a,b) => b.arr - a.arr).slice(0, 6);

  // Renewal book trend by quarter (mini bars)
  const qChart = useMemoRR(() => {
    return ["Q2","Q3","Q4","Q1+1"].map(q => {
      const arr = (quartersData[q] || []).reduce((s,r) => s+r.arr, 0);
      const risk = (quartersData[q] || []).filter(r => r.churnSig > 65).reduce((s,r) => s+r.arr, 0);
      return { q, arr, risk, count: (quartersData[q]||[]).length };
    });
  }, [quartersData]);
  const maxQArr = Math.max(...qChart.map(c => c.arr), 1);

  // Action queue — sorted by ARR × churn signal
  const actionQueue = current
    .map(r => ({ r, score: r.arr * (r.churnSig / 100) }))
    .filter(x => x.r.churnSig > 30)
    .sort((a,b) => b.score - a.score)
    .slice(0, 10)
    .map(x => x.r);

  return (
    <>
      <div style={{display:"flex", gap:0, background:"var(--panel-2)", borderBottom:"1px solid var(--hair-2)"}}>
        {[["review","REVIEW · QUARTERLY"], ["list","RENEWAL LIST"]].map(([id, label]) => (
          <div key={id}
               onClick={() => setSubTab(id)}
               className={"subtab" + (subTab === id ? " on" : "")}>
            {label}
          </div>
        ))}
      </div>
      {subTab === "list" && <window.RenewalsPage/>}
      {subTab === "review" && (<>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}>
          <div className="k">Renewals · {quarter} <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{current.length}</div>
          <div className="d dim">accounts up</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}>
          <div className="k">ARR Up <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{window.RD.fmtMoneyShort(totalArr)}</div>
        </div>
        <div className="kpi-cell">
          <div className="k">GRR Target / Actual</div>
          <div className={"v " + (grr >= 0.92 ? "up" : "dn")}>{Math.round(grr*100)}%</div>
          <div className="d dim">target 92%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">NRR</div>
          <div className="v up">{Math.round(nrr*100)}%</div>
          <div className="d up">▲ +2pt QoQ</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}>
          <div className="k">On Track <span className="kpi-drill-chev">↗</span></div>
          <div className="v up">{onTrack.length}</div>
          <div className="d dim">{window.RD.fmtMoneyShort(arrOnTrack)}</div>
        </div>
        <div className="kpi-cell" style={{cursor:"pointer"}} onClick={() => openPopout({kind:"drill", preset:"renewalsAll"})}>
          <div className="k">Watch</div>
          <div className="v fl">{watch.length}</div>
          <div className="d fl mono-num">{window.RD.fmtMoneyShort(arrWatch)}</div>
        </div>
        <div className="kpi-cell problem" onClick={() => openPopout({kind:"drill", preset:"arrAtRisk"})} style={{cursor:"pointer"}}>
          <div className="k">At Risk <span className="problem-dot"></span> <span className="kpi-drill-chev">↗</span></div>
          <div className="v dn">{atRisk.length}</div>
          <div className="d dn mono-num">{window.RD.fmtMoneyShort(arrAtRisk)}</div>
        </div>
      </div>

      <Tape label="RNW REVIEW TAPE"/>

      {/* Quarter picker + book chart */}
      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>QUARTER</span>
        {["Q2","Q3","Q4","Q1+1"].map(q => (
          <Chip key={q} on={quarter === q} onClick={() => setQuarter(q)}>{q === "Q1+1" ? "Q1 '27" : q + " '26"}</Chip>
        ))}
        <span style={{flex:1}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({
            _label: "Renewal Review · " + quarter,
            quarter, totalArr, atRisk: atRisk.length, arrAtRisk,
            redFlagAccounts: topRedFlags.slice(0,4).map(r => ({account:r.account, arr:r.arr, churnSig:r.churnSig, flags:r.flags}))
          });
          setAI(true);
        }}>ASK CLAUDE TO PRIORITIZE ↗</span>
      </div>

      <div className="dash-grid" style={{gridTemplateColumns:"1.1fr 1.1fr 1fr", padding:"8px 8px 0"}}>
        {/* Book trend by Q */}
        <div className="dash-card">
          <div className="dash-card-h"><span>RENEWAL BOOK · NEXT 4 QUARTERS</span><span className="dim">ARR up · ARR at-risk</span></div>
          {qChart.map(c => {
            const w = (c.arr / maxQArr) * 100;
            const riskW = (c.risk / maxQArr) * 100;
            const qLabel = c.q === "Q1+1" ? "Q1 '27" : c.q + " '26";
            return (
              <div key={c.q} className={"q-row " + (c.q === quarter ? "q-row-on" : "")} onClick={() => setQuarter(c.q)}>
                <span className="q-label">{qLabel}</span>
                <div className="q-track">
                  <div className="q-fill" style={{width: w + "%"}}></div>
                  <div className="q-risk-fill" style={{width: riskW + "%"}}></div>
                </div>
                <span className="q-num mono-num"><b>{window.RD.fmtMoneyShort(c.arr)}</b> <span className="dim">({c.count})</span></span>
              </div>
            );
          })}
          <div style={{marginTop:8, paddingTop:8, borderTop:"1px solid var(--hair)", display:"flex", gap:14, fontSize:10, color:"var(--dim)"}}>
            <span><span style={{display:"inline-block", width:8, height:8, background:"var(--accent)", marginRight:4, verticalAlign:"middle"}}></span>ARR up</span>
            <span><span style={{display:"inline-block", width:8, height:8, background:"var(--red)", marginRight:4, verticalAlign:"middle"}}></span>at-risk</span>
          </div>
        </div>

        {/* Performance metrics — drillable */}
        <div className="dash-card">
          <div className="dash-card-h"><span>PERFORMANCE · {quarter === "Q1+1" ? "Q1 '27" : quarter + " '26"}</span></div>
          <PerfRow label="GRR (Gross Retention)" value={Math.round(grr*100)+"%"} target={"92%"} tone={grr >= 0.92 ? "up" : "dn"} bar={grr/1} target0={0.92}/>
          <PerfRow label="NRR (Net Retention)" value={Math.round(nrr*100)+"%"} target={"105%"} tone={nrr >= 1.05 ? "up" : "fl"} bar={Math.min(1, nrr/1.2)} target0={1.05/1.2}/>
          <PerfRow label="On-Track Coverage" value={Math.round(onTrack.length/Math.max(1,current.length)*100)+"%"} target={"≥70%"} tone={onTrack.length/Math.max(1,current.length) >= 0.7 ? "up" : "dn"} bar={onTrack.length/Math.max(1,current.length)} target0={0.7}/>
          <PerfRow label="At-Risk Concentration" value={Math.round(arrAtRisk/Math.max(1,totalArr)*100)+"%"} target={"≤15%"} tone={arrAtRisk/Math.max(1,totalArr) <= 0.15 ? "up" : "dn"} bar={arrAtRisk/Math.max(1,totalArr)} target0={0.15} invert/>
          <PerfRow label="Expansion Pipe Mix" value={Math.round(expansionTargets.length/Math.max(1,current.length)*100)+"%"} target={"≥25%"} tone={expansionTargets.length/Math.max(1,current.length) >= 0.25 ? "up" : "fl"} bar={expansionTargets.length/Math.max(1,current.length)} target0={0.25}/>
        </div>

        {/* Red flags */}
        <div className="dash-card">
          <div className="dash-card-h">
            <span>RED FLAGS · TOP 6 BY ARR</span>
            <span className="dim">{atRisk.length} total at-risk</span>
          </div>
          {topRedFlags.length === 0 && <div className="dim" style={{padding:14, fontSize:11}}>No at-risk accounts this quarter — celebrate.</div>}
          {topRedFlags.map(r => (
            <div key={r.id} className="rr-flag-row" onClick={() => openPopout({kind:"renewal", id:r.id})}>
              <div className="rr-flag-l">
                <div className="rr-flag-acct"><b>{r.account}</b></div>
                <div className="rr-flag-flags">{r.flags.slice(0,2).join(" · ")}</div>
              </div>
              <div className="rr-flag-r">
                <div className="rr-flag-arr mono-num">{window.RD.fmtMoneyShort(r.arr)}</div>
                <div className="rr-flag-sig dn mono-num"><span className="problem-dot"></span>{r.churnSig}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Action queue */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h">
          <span>ACTION QUEUE · {actionQueue.length} ACCOUNTS</span>
          <span className="dim">sorted by ARR × churn signal · click to drill</span>
        </div>
        <div style={{padding:"0 14px"}}>
          <table className="rr-action-table">
            <thead><tr>
              <th>Account</th>
              <th>Status</th>
              <th>CSM</th>
              <th style={{textAlign:"right"}}>ARR</th>
              <th>Renews</th>
              <th>Churn Sig</th>
              <th>Usage Δ</th>
              <th>Tickets</th>
              <th>Flags</th>
              <th>Next Action</th>
            </tr></thead>
            <tbody>
              {actionQueue.map(r => {
                const action = r.churnSig > 80 ? "EXEC ESCALATE"
                  : r.churnSig > 65 ? "SAVE PLAY · MULTI-THREAD"
                  : r.churnSig > 50 ? "QBR + EXPANSION MOTION"
                  : "USAGE REVIEW";
                return (
                  <tr key={r.id} onClick={() => openPopout({kind:"renewal", id:r.id})} style={{cursor:"pointer"}}
                      className={r.churnSig > 65 ? "problem-row" : ""}>
                    <td><b>{r.account}</b> <span className="dim">{r.segment}</span></td>
                    <td><span className={"tag " + (r.status === "At Risk" ? "c" : r.status === "Watch" ? "w" : "n")}>{r.status}</span></td>
                    <td>{r.csm}</td>
                    <td className="num">{window.RD.fmtMoney(r.arr)}</td>
                    <td className="dim mono-num">{r.renewalDate}</td>
                    <td className={"mono-num " + (r.churnSig > 65 ? "dn" : "fl")}>{r.churnSig > 65 && <span className="problem-dot"></span>}{r.churnSig}</td>
                    <td className={r.usageDelta < -0.1 ? "dn" : r.usageDelta > 0.05 ? "up" : "dim"}>{r.usageDelta > 0 ? "+" : ""}{Math.round(r.usageDelta*100)}%</td>
                    <td className={r.supportTickets > 12 ? "fl mono-num" : "dim mono-num"}>{r.supportTickets}</td>
                    <td className="muted" style={{fontSize:10, maxWidth:240, whiteSpace:"normal"}}>{r.flags.slice(0,2).join(" · ")}</td>
                    <td className={r.churnSig > 65 ? "amber" : "dim"} style={{fontSize:10, fontWeight:700}}>{action}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expansion plays */}
      {expansionTargets.length > 0 && (
        <div className="zone" style={{marginTop:8}}>
          <div className="zone-h">
            <span>EXPANSION TARGETS · HEALTHY w/ ROOM TO GROW</span>
            <span className="dim">{expansionTargets.length} accounts</span>
          </div>
          <div style={{padding:"0 14px"}}>
            <table className="rr-action-table">
              <thead><tr>
                <th>Account</th>
                <th>CSM</th>
                <th style={{textAlign:"right"}}>ARR</th>
                <th>Renews</th>
                <th>Usage Δ</th>
                <th>NPS</th>
                <th>Play</th>
              </tr></thead>
              <tbody>
                {expansionTargets.map(r => (
                  <tr key={r.id} onClick={() => openPopout({kind:"renewal", id:r.id})} style={{cursor:"pointer"}}>
                    <td><b>{r.account}</b></td>
                    <td>{r.csm}</td>
                    <td className="num">{window.RD.fmtMoney(r.arr)}</td>
                    <td className="dim mono-num">{r.renewalDate}</td>
                    <td className="up">+{Math.round(r.usageDelta*100)}%</td>
                    <td>{r.npsTrend}</td>
                    <td className="up" style={{fontSize:10, fontWeight:700}}>UPSELL · CROSS-SELL · MULTI-YEAR</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>)}
    </>
  );
}

function PerfRow({ label, value, target, tone, bar, target0, invert }) {
  const color = tone === "up" ? "var(--green)" : tone === "fl" ? "var(--yellow)" : "var(--red)";
  return (
    <div className="perf-row">
      <span className="perf-l">{label}</span>
      <div className="perf-track">
        <div className="perf-fill" style={{width: Math.min(100, bar*100) + "%", background: color}}></div>
        <div className="perf-tgt" style={{left: Math.min(100, target0*100) + "%"}}></div>
      </div>
      <span className={"perf-v mono-num " + tone}>{value}</span>
      <span className="perf-tgt-lbl dim mono-num">tgt {target}</span>
    </div>
  );
}

Object.assign(window, { RenewalReviewPage });
