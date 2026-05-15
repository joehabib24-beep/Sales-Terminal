/* =========================================================================
   MARKETING — inbound volume, conversion, channel mix, leading indicators
   ========================================================================= */

const { useState: useStateM, useMemo: useMemoM } = React;

function MarketingPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [horizon, setHorizon] = useStateM("QTD");

  // Aggregate campaign-level data + synthesize leads/MQL/inbound
  const agg = useMemoM(() => {
    const cs = window.RD.CAMPAIGNS;
    const totalLeads = cs.reduce((s,c) => s+c.leads, 0);
    const totalMqls = cs.reduce((s,c) => s+c.mqls, 0);
    const totalSqls = cs.reduce((s,c) => s+c.sqls, 0);
    const totalPipe = cs.reduce((s,c) => s+c.oppsAmt, 0);
    const totalWon = cs.reduce((s,c) => s+c.wonAmt, 0);
    const totalSpend = cs.reduce((s,c) => s+c.spend, 0);

    // By type
    const types = {};
    cs.forEach(c => {
      if (!types[c.type]) types[c.type] = { leads:0, mqls:0, sqls:0, spend:0, oppsAmt:0, wonAmt:0, count:0 };
      types[c.type].leads += c.leads;
      types[c.type].mqls += c.mqls;
      types[c.type].sqls += c.sqls;
      types[c.type].spend += c.spend;
      types[c.type].oppsAmt += c.oppsAmt;
      types[c.type].wonAmt += c.wonAmt;
      types[c.type].count += 1;
    });

    return { totalLeads, totalMqls, totalSqls, totalPipe, totalWon, totalSpend, types };
  }, []);

  // Synthetic 12-week lead volume by week
  const weeklyTrend = useMemoM(() => {
    let seed = 13;
    const r = () => { seed = (seed*9301+49297)%233280; return seed/233280; };
    return Array.from({length: 12}, () => Math.round(agg.totalLeads/12 * (0.7 + r()*0.6)));
  }, [agg.totalLeads]);

  // ICP fit distribution (synth)
  const icpDist = useMemoM(() => {
    return {
      ideal: Math.round(agg.totalMqls * 0.32),
      good:  Math.round(agg.totalMqls * 0.41),
      stretch: Math.round(agg.totalMqls * 0.18),
      poor:  agg.totalMqls - Math.round(agg.totalMqls * 0.32) - Math.round(agg.totalMqls * 0.41) - Math.round(agg.totalMqls * 0.18)
    };
  }, [agg.totalMqls]);

  // Inbound vs outbound split (from campaign types)
  const inboundTypes = ["Inbound","Webinar","Content","Email","Paid"];
  const inbound = Object.entries(agg.types).filter(([k]) => inboundTypes.includes(k)).reduce((s,[,v]) => s+v.leads, 0);
  const outbound = agg.totalLeads - inbound;

  // Top campaigns by pipe ratio
  const topCampaigns = [...window.RD.CAMPAIGNS].sort((a,b) => b.pipelineRatio - a.pipelineRatio).slice(0, 6);

  // Channel rows for performance table
  const channels = Object.entries(agg.types).map(([type, v]) => ({
    type,
    ...v,
    mqlRate: v.leads ? v.mqls/v.leads : 0,
    sqlRate: v.mqls ? v.sqls/v.mqls : 0,
    cpl: v.leads ? v.spend/v.leads : 0,
    pipeRatio: v.spend ? v.oppsAmt/v.spend : 0,
    cac: v.wonAmt ? v.spend / Math.max(1, Math.round(v.wonAmt/100000)) : 0
  })).sort((a,b) => b.pipeRatio - a.pipeRatio);

  // SDR activity synth
  const sdr = {
    email: 28420, emailReply: 0.046, emailBooked: 1180,
    call: 8148, callConnect: 0.18, callConv: 612,
    meetings: 1844, meetingsHeld: 0.76, meetingsSQL: 0.042
  };

  return (
    <>
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
        <div className="kpi-cell kpi-drill" data-hub-focus="mql" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}>
          <div className="k">MQLs · {horizon} <span className="kpi-drill-chev">↗</span></div>
          <div className="v">{agg.totalMqls.toLocaleString()}</div>
          <div className="d up">▲ 12.4%</div>
        </div>
        <div className="kpi-cell" data-hub-focus="sql">
          <div className="k">MQL → SQL</div>
          <div className="v">{Math.round(agg.totalSqls/agg.totalMqls*100)}%</div>
          <div className="d dim">{agg.totalSqls.toLocaleString()} SQLs</div>
        </div>
        <div className="kpi-cell">
          <div className="k">ICP Fit %</div>
          <div className="v up">{Math.round(icpDist.ideal/agg.totalMqls*100)}%</div>
          <div className="d dim">ideal-fit MQLs</div>
        </div>
        <div className="kpi-cell">
          <div className="k">CPL Blended</div>
          <div className="v">${Math.round(agg.totalSpend/agg.totalLeads)}</div>
          <div className="d dn">▼ +$8</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}>
          <div className="k">$ Sourced <span className="kpi-drill-chev">↗</span></div>
          <div className="v up">{window.RD.fmtMoneyShort(agg.totalPipe)}</div>
          <div className="d dim">{(agg.totalPipe/agg.totalSpend).toFixed(1)}× spend</div>
        </div>
        <div className="kpi-cell kpi-drill" onClick={() => openPopout({kind:"drill", preset:"wonQ"})}>
          <div className="k">$ Won (mkt) <span className="kpi-drill-chev">↗</span></div>
          <div className="v up">{window.RD.fmtMoneyShort(agg.totalWon)}</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Marketing CAC</div>
          <div className="v">{window.RD.fmtMoney(agg.totalSpend / Math.max(1, Math.round(agg.totalWon/100000)))}</div>
          <div className="d up">▲ −$1.2K</div>
        </div>
      </div>

      <Tape label="MKT TAPE"/>

      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>HORIZON</span>
        {["WTD","QTD","L90","L12M"].map(h => (
          <Chip key={h} on={horizon===h} onClick={() => setHorizon(h)}>{h}</Chip>
        ))}
        <span style={{flex:1}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({ _label:"Marketing performance", totalMqls: agg.totalMqls, sourcedPipe: agg.totalPipe, channels: channels.slice(0,5) });
          setAI(true);
        }}>ASK CLAUDE TO ANALYZE ↗</span>
      </div>

      <div className="dash-grid" style={{gridTemplateColumns:"1.2fr 1fr 1fr", padding:"8px 8px 0"}}>
        {/* Lead volume trend */}
        <div className="dash-card">
          <div className="dash-card-h"><span>LEAD VOLUME · 12W</span><span className="dim">{agg.totalLeads.toLocaleString()} total · {weeklyTrend[weeklyTrend.length-1]} this wk</span></div>
          <div style={{padding:"6px 0"}}>
            <MiniSpark data={weeklyTrend} w={460} h={88} color="var(--accent)"/>
          </div>
          <div style={{marginTop:6, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)", display:"flex", justifyContent:"space-between"}}>
            <span>12w ago</span>
            <span>avg <b className="mono-num">{Math.round(weeklyTrend.reduce((a,b)=>a+b,0)/weeklyTrend.length)}/wk</b></span>
            <span>now <b className="mono-num">{weeklyTrend[weeklyTrend.length-1]}/wk</b></span>
          </div>
          <div style={{marginTop:10, paddingTop:10, borderTop:"1px solid var(--hair)"}}>
            <div className="dash-card-h" style={{marginBottom:8, fontSize:9, color:"var(--dim)"}}>INBOUND vs OUTBOUND · QTD</div>
            <div className="io-split">
              <div className="io-cell">
                <div className="io-k">INBOUND</div>
                <div className="io-v up">{inbound.toLocaleString()}</div>
                <div className="io-d dim">{Math.round(inbound/agg.totalLeads*100)}%</div>
              </div>
              <div className="io-cell">
                <div className="io-k">OUTBOUND</div>
                <div className="io-v">{outbound.toLocaleString()}</div>
                <div className="io-d dim">{Math.round(outbound/agg.totalLeads*100)}%</div>
              </div>
            </div>
            <div className="io-bar">
              <div className="io-bar-in" style={{width: (inbound/agg.totalLeads*100) + "%"}}></div>
              <div className="io-bar-out" style={{width: (outbound/agg.totalLeads*100) + "%"}}></div>
            </div>
          </div>
        </div>

        {/* ICP fit distribution + funnel */}
        <div className="dash-card">
          <div className="dash-card-h"><span>ICP FIT · MQL POOL</span><span className="dim">lead quality</span></div>
          <div className="icp-dist">
            <div className="icp-dist-row up">
              <span className="icp-dist-l">Ideal</span>
              <div className="icp-dist-bar"><div className="icp-dist-fill" style={{width: icpDist.ideal/agg.totalMqls*100 + "%", background:"var(--green)"}}></div></div>
              <span className="icp-dist-v mono-num">{icpDist.ideal}</span>
              <span className="icp-dist-pct mono-num up">{Math.round(icpDist.ideal/agg.totalMqls*100)}%</span>
            </div>
            <div className="icp-dist-row">
              <span className="icp-dist-l">Good Fit</span>
              <div className="icp-dist-bar"><div className="icp-dist-fill" style={{width: icpDist.good/agg.totalMqls*100 + "%", background:"var(--accent)"}}></div></div>
              <span className="icp-dist-v mono-num">{icpDist.good}</span>
              <span className="icp-dist-pct mono-num">{Math.round(icpDist.good/agg.totalMqls*100)}%</span>
            </div>
            <div className="icp-dist-row">
              <span className="icp-dist-l">Stretch</span>
              <div className="icp-dist-bar"><div className="icp-dist-fill" style={{width: icpDist.stretch/agg.totalMqls*100 + "%", background:"var(--yellow)"}}></div></div>
              <span className="icp-dist-v mono-num">{icpDist.stretch}</span>
              <span className="icp-dist-pct mono-num fl">{Math.round(icpDist.stretch/agg.totalMqls*100)}%</span>
            </div>
            <div className="icp-dist-row dn">
              <span className="icp-dist-l">Poor Fit</span>
              <div className="icp-dist-bar"><div className="icp-dist-fill" style={{width: icpDist.poor/agg.totalMqls*100 + "%", background:"var(--red)"}}></div></div>
              <span className="icp-dist-v mono-num">{icpDist.poor}</span>
              <span className="icp-dist-pct mono-num dn">{Math.round(icpDist.poor/agg.totalMqls*100)}%</span>
            </div>
          </div>
          <div style={{marginTop:14, paddingTop:10, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)"}}>
            Ideal+Good <b className="up mono-num">{Math.round((icpDist.ideal+icpDist.good)/agg.totalMqls*100)}%</b> · target 70% · {icpDist.poor > agg.totalMqls*0.15 ? <span className="dn">⚠ poor-fit rate high</span> : <span className="up">✓ within band</span>}
          </div>
        </div>

        {/* MQL → SQL → Pipe conversion */}
        <div className="dash-card">
          <div className="dash-card-h"><span>FUNNEL · LEAD → WON</span><span className="dim">{horizon}</span></div>
          <MarketingFunnel
            leads={agg.totalLeads}
            mqls={agg.totalMqls}
            sqls={agg.totalSqls}
            won={Math.round(agg.totalWon/100000)}/>
        </div>
      </div>

      {/* SDR activity */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>SDR OUTBOUND ENGAGEMENT · QTD</span></div>
        <div className="sdr-grid">
          <div className="sdr-cell">
            <div className="sdr-h"><span>EMAIL</span><span className="up">▲ 8.2%</span></div>
            <div className="sdr-v">{sdr.email.toLocaleString()}</div>
            <div className="sdr-d">{Math.round(sdr.email/32).toLocaleString()} / SDR · {Math.round(sdr.emailReply*100*10)/10}% reply · {sdr.emailBooked.toLocaleString()} booked</div>
            <div className="sdr-sentiment">
              <div style={{width:"62%", background:"var(--green)"}}></div>
              <div style={{width:"18%", background:"var(--yellow)"}}></div>
              <div style={{width:"8%", background:"var(--red)"}}></div>
            </div>
          </div>
          <div className="sdr-cell">
            <div className="sdr-h"><span>CALLS</span><span className="up">▲ 22%</span></div>
            <div className="sdr-v">{sdr.call.toLocaleString()}</div>
            <div className="sdr-d">{Math.round(sdr.call/32)} / SDR · {Math.round(sdr.callConnect*100)}% connect · {sdr.callConv} convos</div>
            <div className="sdr-sentiment">
              <div style={{width:"18%", background:"var(--green)"}}></div>
              <div style={{width:"42%", background:"var(--yellow)"}}></div>
              <div style={{width:"8%", background:"var(--red)"}}></div>
            </div>
          </div>
          <div className="sdr-cell">
            <div className="sdr-h"><span>MEETINGS</span><span className="dn">▼ 6%</span></div>
            <div className="sdr-v">{sdr.meetings.toLocaleString()}</div>
            <div className="sdr-d">{Math.round(sdr.meetings/32)} / SDR · {Math.round(sdr.meetingsHeld*100)}% held · {Math.round(sdr.meetingsSQL*100*10)/10}% to SQL</div>
            <div className="sdr-sentiment">
              <div style={{width:"74%", background:"var(--green)"}}></div>
              <div style={{width:"14%", background:"var(--yellow)"}}></div>
              <div style={{width:"12%", background:"var(--red)"}}></div>
            </div>
          </div>
        </div>
      </div>

      {/* Channel performance table */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>CHANNEL PERFORMANCE · {channels.length} TYPES</span><span className="dim">sorted by pipe ratio</span></div>
        <table className="book-table">
          <thead><tr>
            <th>Channel</th>
            <th>Campaigns</th>
            <th style={{textAlign:"right"}}>Leads</th>
            <th style={{textAlign:"right"}}>MQLs</th>
            <th>MQL Rate</th>
            <th style={{textAlign:"right"}}>SQLs</th>
            <th>SQL Rate</th>
            <th style={{textAlign:"right"}}>CPL</th>
            <th style={{textAlign:"right"}}>Pipe $</th>
            <th>Pipe Ratio</th>
            <th style={{textAlign:"right"}}>CAC</th>
          </tr></thead>
          <tbody>
            {channels.map(ch => (
              <tr key={ch.type}>
                <td><b>{ch.type}</b></td>
                <td>{ch.count}</td>
                <td className="num">{ch.leads.toLocaleString()}</td>
                <td className="num">{ch.mqls.toLocaleString()}</td>
                <td className={"mono-num " + (ch.mqlRate >= 0.3 ? "up" : ch.mqlRate >= 0.18 ? "fl" : "dn")}>{Math.round(ch.mqlRate*100)}%</td>
                <td className="num">{ch.sqls.toLocaleString()}</td>
                <td className={"mono-num " + (ch.sqlRate >= 0.4 ? "up" : ch.sqlRate >= 0.22 ? "fl" : "dn")}>{Math.round(ch.sqlRate*100)}%</td>
                <td className="num">${Math.round(ch.cpl)}</td>
                <td className="num">{window.RD.fmtMoneyShort(ch.oppsAmt)}</td>
                <td className={"mono-num " + (ch.pipeRatio >= 5 ? "up" : ch.pipeRatio >= 3 ? "fl" : "dn")}>{ch.pipeRatio.toFixed(1)}×</td>
                <td className="num">{window.RD.fmtMoney(ch.cac)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Top campaigns */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h">
          <span>TOP CAMPAIGNS · BY PIPE RATIO</span>
          <span className="dim" style={{cursor:"pointer", fontWeight:500}} onClick={() => openPopout({kind:"drill", preset:"campaignsActive"})}>VIEW ALL ↗</span>
        </div>
        <table className="book-table">
          <thead><tr>
            <th>Campaign</th>
            <th>Type</th>
            <th style={{textAlign:"right"}}>Spend</th>
            <th style={{textAlign:"right"}}>MQLs</th>
            <th style={{textAlign:"right"}}>SQLs</th>
            <th style={{textAlign:"right"}}>Pipe</th>
            <th style={{textAlign:"right"}}>Won</th>
            <th>Ratio</th>
          </tr></thead>
          <tbody>
            {topCampaigns.map(c => (
              <tr key={c.id} onClick={() => openPopout({kind:"campaign", id:c.id})} style={{cursor:"pointer"}}>
                <td><b>{c.name}</b></td>
                <td className="dim">{c.type}</td>
                <td className="num">{window.RD.fmtMoneyShort(c.spend)}</td>
                <td className="num">{c.mqls.toLocaleString()}</td>
                <td className="num">{c.sqls.toLocaleString()}</td>
                <td className="num up">{window.RD.fmtMoneyShort(c.oppsAmt)}</td>
                <td className="num up">{window.RD.fmtMoneyShort(c.wonAmt)}</td>
                <td className={"mono-num " + (c.pipelineRatio >= 5 ? "up" : c.pipelineRatio >= 3 ? "fl" : "dn")}>{c.pipelineRatio}×</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MarketingFunnel({ leads, mqls, sqls, won }) {
  const steps = [
    { label:"LEADS",  v:leads, color:"var(--b1)" },
    { label:"MQL",    v:mqls, color:"var(--b2)" },
    { label:"SQL",    v:sqls, color:"var(--b3)" },
    { label:"WON",    v:won, color:"var(--green)" }
  ];
  const top = steps[0].v;
  return (
    <div className="cmp-funnel">
      {steps.map((s, i) => {
        const w = 30 + (s.v / top) * 70;
        const conv = i > 0 ? s.v / steps[i-1].v : 1;
        return (
          <div key={s.label} className="cmp-fn-row">
            <span className="cmp-fn-l">{s.label}</span>
            <div className="cmp-fn-bar" style={{width: w + "%", background: s.color}}>
              <span className="cmp-fn-n">{s.v.toLocaleString()}</span>
            </div>
            <span className="cmp-fn-conv">{i > 0 && <span className={conv >= 0.3 ? "up" : conv >= 0.1 ? "fl" : "dn"}>{(conv*100).toFixed(conv < 0.02 ? 2 : 1)}%</span>}</span>
          </div>
        );
      })}
      <div style={{marginTop:12, paddingTop:10, borderTop:"1px solid var(--hair)", fontSize:11, color:"var(--muted)"}}>
        End-to-end <b className="amber mono-num">{(won/leads*100).toFixed(2)}%</b> · MQL→Won <b className="mono-num">{(won/mqls*100).toFixed(2)}%</b>
      </div>
    </div>
  );
}

Object.assign(window, { MarketingPage });
