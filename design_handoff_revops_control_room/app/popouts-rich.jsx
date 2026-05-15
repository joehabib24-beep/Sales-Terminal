/* =========================================================================
   ENHANCED POPOUTS — rich Account, Campaign, Rep detail views
   Overrides the basic versions in popouts.jsx
   ========================================================================= */

const { useMemo: useMemoR, useState: useStateR } = React;

// Deterministic RNG keyed by string
function seededRand(seedStr) {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) | 0;
  return () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
}

// ==========================================================================
// ACCOUNT POPOUT — rich
// ==========================================================================
function AccountPopoutRich({ id }) {
  const { openPopout, setAIContext, setAI } = useApp();
  const acct = window.RD.findAccount(id);
  if (!acct) return <div style={{padding:30}}>Account not found.</div>;
  const deals = window.RD.dealsForAccount(id);
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const totalOpen = open.reduce((s, d) => s + d.amount, 0);
  const wonAmt = won.reduce((s, d) => s + d.amount, 0);
  const renewal = window.RD.RENEWALS.find(r => r.accountId === id);
  const isProblem = acct.health === "RED";

  const r = useMemoR(() => seededRand(id), [id]);

  // Synth: ICP fit components
  const icp = useMemoR(() => {
    const random = seededRand(id + "-icp");
    return {
      total: Math.round(58 + random()*36),
      industry: Math.round(50 + random()*45),
      size: Math.round(55 + random()*40),
      tech: Math.round(40 + random()*55),
      maturity: Math.round(45 + random()*50),
      geo: Math.round(60 + random()*38),
    };
  }, [id]);

  // Synth: stakeholders (richer than before)
  const stakeholders = useMemoR(() => {
    const titles = [
      ["Sarah Choi","VP Ops","champion","positive",2],
      ["Mark Linder","CFO","economic","neutral",8],
      ["Diego Pares","IT Director","user","positive",1],
      ["Anita Vohra","GM","exec","negative",14],
      ["Renee Park","Procurement","gatekeeper","neutral",4],
      ["Wes Tanaka","Sec Eng","blocker","negative",21],
      ["Iris Mori","Eng Lead","user","positive",3]
    ];
    const random = seededRand(id + "-stake");
    const N = 4 + Math.floor(random()*3);
    return titles.slice(0, N);
  }, [id]);

  // Persona coverage check
  const idealPersonas = ["Economic Buyer","Champion","User","IT/Sec","Procurement","Exec Sponsor"];
  const coveredPersonas = useMemoR(() => {
    const map = { economic: "Economic Buyer", champion: "Champion", user: "User", blocker: "IT/Sec", gatekeeper: "Procurement", exec: "Exec Sponsor" };
    return new Set(stakeholders.map(s => map[s[2]]).filter(Boolean));
  }, [stakeholders]);

  // Activity heatmap — last 30 days
  const activity = useMemoR(() => {
    const random = seededRand(id + "-act");
    return Array.from({length: 30}, (_, i) => Math.floor(random() * (i > 22 ? 6 : 3)));
  }, [id]);

  // Buying signals (synth)
  const signals = useMemoR(() => {
    const all = [
      { type:"pricing", label:"Pricing page · multiple visits", days:2, tone:"up" },
      { type:"docs",    label:"Security docs downloaded", days:3, tone:"up" },
      { type:"meeting", label:"Multi-thread mtg w/ Sec Eng", days:5, tone:"up" },
      { type:"job",     label:"Hiring listing matches ICP", days:9, tone:"up" },
      { type:"news",    label:"Announced $40M funding round", days:14, tone:"up" },
      { type:"silence", label:"No activity from EB · 21d", days:21, tone:"dn" },
      { type:"comp",    label:"Visited competitor case study", days:11, tone:"dn" },
      { type:"churn",   label:"Usage down 18% MoM", days:7, tone:"dn" }
    ];
    const random = seededRand(id + "-sig");
    const N = 4 + Math.floor(random() * 3);
    // shuffle deterministically and pick
    return all.sort(() => random() - 0.5).slice(0, N).sort((a,b) => a.days - b.days);
  }, [id]);

  // Health trend 12-week
  const healthTrend = useMemoR(() => {
    const random = seededRand(id + "-trend");
    const target = acct.health === "GREEN" ? 78 : acct.health === "YELLOW" ? 58 : 38;
    return Array.from({length: 12}, (_, i) => Math.max(15, Math.min(95, target + (random()-0.5)*22 + Math.sin(i*0.6)*5)));
  }, [id, acct.health]);

  return (
    <div className="deal-pop">
      {/* Header banner */}
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6, flexWrap:"wrap"}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{acct.id}</span>
            <span className="tag b">{acct.segment}</span>
            <span className="tag b">{acct.region}</span>
            <span className="tag b">{acct.vertical}</span>
            <span className={"tag " + (acct.health === "GREEN" ? "n" : acct.health === "YELLOW" ? "w" : "c")}>{acct.health}</span>
            <span className="tag" style={{background:"rgba(125,211,252,.12)", color:"var(--blue)", borderColor:"rgba(125,211,252,.4)"}}>ICP {icp.total}</span>
          </div>
          <div style={{fontSize:24, fontWeight:800, fontFamily:"Inter, sans-serif", letterSpacing:"-.01em"}}>{acct.name}</div>
          <div className="muted" style={{marginTop:4, fontSize:11}}>{acct.employees.toLocaleString()} employees · {acct.tenure}y tenure · {acct.productCount} products · last touch {acct.lastTouch}d</div>
        </div>
        <div style={{display:"flex", flexDirection:"column", gap:6, alignItems:"flex-end"}}>
          <span className="btn primary" onClick={() => {
            setAIContext({ _label: acct.name, account: { name:acct.name, segment:acct.segment, region:acct.region, vertical:acct.vertical, arr:acct.arr, health:acct.health, lastTouch:acct.lastTouch, signals: signals.map(s=>s.label) }});
            setAI(true);
          }}>ASK CLAUDE ↗</span>
        </div>
      </div>

      {/* Stat strip */}
      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="ARR" value={window.RD.fmtMoney(acct.arr)} tone="up"/>
        <StatBlock label="Open Pipe" value={window.RD.fmtMoneyShort(totalOpen)} sub={open.length + " deals"}/>
        <StatBlock label="Lifetime Won" value={window.RD.fmtMoneyShort(wonAmt)} sub={won.length + " deals"}/>
        <StatBlock label="Win Rate" value={Math.round(won.length / Math.max(1, won.length + lost.length) * 100) + "%"} sub={won.length + "/" + (won.length+lost.length)}/>
        <StatBlock label="Last Touch" value={acct.lastTouch + "d"} tone={acct.lastTouch > 21 ? "dn" : "up"}/>
        <StatBlock label="Personas Covered" value={coveredPersonas.size + " / " + idealPersonas.length}
          tone={coveredPersonas.size >= 4 ? "up" : coveredPersonas.size >= 2 ? "fl" : "dn"}
          problem={coveredPersonas.size < 2}/>
        {renewal && <StatBlock label="Renewal" value={renewal.renewalDate}
          tone={renewal.churnSig > 60 ? "dn" : "up"}
          problem={renewal.churnSig > 65}
          sub={"churn-sig " + renewal.churnSig}/>}
      </div>

      {/* Body — 3 columns */}
      <div className="deal-pop-body" style={{gridTemplateColumns:"1fr 1.2fr 320px"}}>
        {/* LEFT — ICP + Personas + Activity */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">ICP FIT · {icp.total}/100</div>
            <div className="deal-card-b" style={{padding:14}}>
              <IcpBar label="Industry" v={icp.industry}/>
              <IcpBar label="Company Size" v={icp.size}/>
              <IcpBar label="Tech Stack" v={icp.tech}/>
              <IcpBar label="Buying Maturity" v={icp.maturity}/>
              <IcpBar label="Geography" v={icp.geo}/>
            </div>
          </div>

          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">PERSONA COVERAGE · {coveredPersonas.size} of {idealPersonas.length}</div>
            <div className="deal-card-b" style={{padding:"6px 14px 12px"}}>
              <div className="persona-grid">
                {idealPersonas.map(p => (
                  <div key={p} className={"persona-cell" + (coveredPersonas.has(p) ? " on" : " off")}>
                    <span className="persona-dot"></span>
                    <span className="persona-lbl">{p}</span>
                  </div>
                ))}
              </div>
              {coveredPersonas.size < 4 && (
                <div className="wr-callout fl" style={{marginTop:8}}>
                  ⚠ Coverage gap. Map {[...idealPersonas].filter(p => !coveredPersonas.has(p)).slice(0,2).join(" & ")} before next milestone.
                </div>
              )}
            </div>
          </div>

          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h"><span>ACTIVITY · 30 DAYS</span><span className="dim">{activity.reduce((a,b)=>a+b,0)} touches</span></div>
            <div className="deal-card-b" style={{padding:14}}>
              <div className="acct-act-grid">
                {activity.map((v, i) => (
                  <div key={i} className="acct-act-cell" style={{
                    background: v === 0 ? "var(--hair)" : "rgba(255,181,71," + (0.18 + v*0.18) + ")",
                    borderColor: v > 3 ? "var(--accent)" : "transparent"
                  }}></div>
                ))}
              </div>
              <div style={{fontSize:10, color:"var(--dim)", marginTop:6, display:"flex", justifyContent:"space-between"}}>
                <span>30d ago</span><span>today</span>
              </div>
            </div>
          </div>

          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">HEALTH TREND · 12W</div>
            <div className="deal-card-b" style={{padding:14}}>
              <MiniSpark data={healthTrend} w={280} h={50} color={acct.health === "GREEN" ? "var(--green)" : acct.health === "YELLOW" ? "var(--yellow)" : "var(--red)"}/>
              <div style={{fontSize:10, color:"var(--muted)", marginTop:6}}>
                current <b className="mono-num">{Math.round(healthTrend[healthTrend.length-1])}</b> · 12w avg <b className="mono-num">{Math.round(healthTrend.reduce((a,b)=>a+b,0)/healthTrend.length)}</b>
              </div>
            </div>
          </div>
        </div>

        {/* MIDDLE — Deals + Signals + Won/Lost history */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">BUYING SIGNALS · LAST 30D</div>
            <div className="deal-card-b" style={{padding:"4px 0"}}>
              {signals.map((s, i) => (
                <div key={i} className={"signal-row " + s.tone}>
                  <span className="signal-ico">{s.tone === "up" ? "▲" : "▼"}</span>
                  <span className="signal-lbl">{s.label}</span>
                  <span className="signal-days">{s.days}d</span>
                </div>
              ))}
            </div>
          </div>

          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">
              <span>OPEN DEALS · {open.length}</span>
              <span className="dim mono-num">{window.RD.fmtMoneyShort(totalOpen)}</span>
            </div>
            <div className="deal-card-b" style={{padding:0, maxHeight:260, overflow:"auto"}}>
              {open.length === 0 && <div className="dim" style={{padding:14, fontSize:11}}>No open deals.</div>}
              {open.length > 0 && (
                <table>
                  <thead><tr>
                    <th>Name</th><th>Stage</th><th>FCST</th>
                    <th style={{textAlign:"right"}}>Amount</th><th>Close</th><th>R</th>
                  </tr></thead>
                  <tbody>
                    {open.map(d => (
                      <tr key={d.id} onClick={() => openPopout({kind:"deal", id:d.id})} style={{cursor:"pointer"}}>
                        <td>{d.name}</td>
                        <td><StageTag stage={d.stage}/></td>
                        <td><FcstTag f={d.forecast}/></td>
                        <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                        <td className="dim mono-num">{d.closeDate}</td>
                        <td><RiskCell score={d.riskScore}/></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {(won.length + lost.length) > 0 && (
            <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
              <div className="deal-card-h">CLOSED HISTORY · {won.length} won · {lost.length} lost</div>
              <div className="deal-card-b" style={{padding:0, maxHeight:200, overflow:"auto"}}>
                <table>
                  <thead><tr>
                    <th>Name</th><th>Result</th>
                    <th style={{textAlign:"right"}}>Amount</th><th>Close</th><th>Vs</th>
                  </tr></thead>
                  <tbody>
                    {[...won, ...lost].sort((a,b)=>b.amount-a.amount).map(d => (
                      <tr key={d.id} onClick={() => openPopout({kind:"deal", id:d.id})} style={{cursor:"pointer"}}>
                        <td>{d.name}</td>
                        <td>{d.stage === "Closed Won" ? <span className="tag n">WON</span> : <span className="tag c">LOST</span>}</td>
                        <td className="num">{window.RD.fmtMoneyShort(d.amount)}</td>
                        <td className="dim mono-num">{d.closeDate}</td>
                        <td className="dim">{d.competitor || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT — Renewal + Stakeholders + actions */}
        <div className="deal-pop-r">
          {renewal && (
            <div className={"deal-card" + (renewal.churnSig > 65 ? " risk-card" : "")}>
              <div className="deal-card-h">
                {renewal.churnSig > 65 && <span className="problem-dot"></span>}
                RENEWAL · {renewal.status.toUpperCase()}
              </div>
              <div className="deal-card-b" style={{fontSize:11, lineHeight:1.7}}>
                <MetaRow k="Date" v={renewal.renewalDate}/>
                <MetaRow k="ARR" v={window.RD.fmtMoney(renewal.arr)}/>
                <MetaRow k="CSM" v={renewal.csm}/>
                <MetaRow k="Usage Δ" v={<span className={renewal.usageDelta < 0 ? "dn" : "up"}>{renewal.usageDelta > 0 ? "+" : ""}{Math.round(renewal.usageDelta * 100)}%</span>}/>
                <MetaRow k="NPS" v={renewal.npsTrend}/>
                <MetaRow k="Tickets" v={renewal.supportTickets}/>
                <MetaRow k="Exec Mtgs" v={renewal.execMeetings}/>
                <MetaRow k="Churn Sig" v={<span style={{color: renewal.churnSig > 65 ? "var(--red)" : renewal.churnSig > 30 ? "var(--yellow)" : "var(--green)"}}>{renewal.churnSig}</span>}/>
                <div style={{marginTop:8, fontSize:10, color:"var(--dim)"}}>FLAGS:</div>
                {renewal.flags.map((f, i) => <div key={i} style={{
                  padding:"4px 8px", margin:"3px 0",
                  borderLeft:"2px solid " + (renewal.churnSig > 65 ? "var(--red)" : "var(--yellow)"),
                  fontSize:10.5
                }}>{f}</div>)}
              </div>
            </div>
          )}
          <div className="deal-card">
            <div className="deal-card-h">STAKEHOLDERS · {stakeholders.length}</div>
            <div className="deal-card-b" style={{padding:0}}>
              {stakeholders.map((s, i) => (
                <div key={i} className={"stake-row stake-" + s[3]}>
                  <span className="stake-avatar">{s[0].split(" ").map(w=>w[0]).join("")}</span>
                  <div className="stake-meta">
                    <div className="stake-name">{s[0]}</div>
                    <div className="stake-role">{s[1]} · <span className="dim">{s[2]}</span></div>
                  </div>
                  <span className={"stake-sent " + (s[3] === "positive" ? "up" : s[3] === "negative" ? "dn" : "fl")}>
                    {s[3] === "positive" ? "▲" : s[3] === "negative" ? "▼" : "—"}
                  </span>
                  <span className="stake-days mono-num">{s[4]}d</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function IcpBar({ label, v }) {
  const tone = v >= 75 ? "up" : v >= 55 ? "fl" : "dn";
  const color = v >= 75 ? "var(--green)" : v >= 55 ? "var(--yellow)" : "var(--red)";
  return (
    <div className="icp-row">
      <span className="icp-lbl">{label}</span>
      <div className="icp-track"><div className="icp-fill" style={{width: v + "%", background: color}}></div></div>
      <span className={"icp-v mono-num " + tone}>{v}</span>
    </div>
  );
}

// ==========================================================================
// CAMPAIGN POPOUT — rich
// ==========================================================================
function CampaignPopoutRich({ id }) {
  const { openPopout, setAIContext, setAI } = useApp();
  const c = window.RD.findCampaign(id);
  if (!c) return <div style={{padding:30}}>Campaign not found.</div>;

  const isProblem = c.pipelineRatio < 3 && c.status === "Active";
  const r = useMemoR(() => seededRand(id), [id]);

  // synthesize: channel breakdown for the campaign
  const channels = useMemoR(() => {
    const rng = seededRand(id + "-ch");
    const all = ["Email","Social","Paid","Webinar","Direct","Referral"];
    const picks = all.slice(0, 3 + Math.floor(rng()*2));
    const total = c.leads;
    let remaining = total;
    return picks.map((name, i) => {
      const share = i === picks.length - 1 ? remaining : Math.round(total * (0.3 + rng()*0.3));
      remaining -= share;
      return { name, leads: share, mqls: Math.round(share * (0.18 + rng()*0.18)), cr: 0 };
    }).map(x => ({...x, cr: x.leads ? x.mqls/x.leads : 0}));
  }, [id]);

  // synthesize: persona breakdown
  const personas = useMemoR(() => {
    const rng = seededRand(id + "-pers");
    const list = ["CRO","VP Sales","VP RevOps","Sales Director","RevOps Mgr","Sales Ops","SDR Mgr"];
    let total = c.sqls;
    return list.slice(0, 5).map((p, i, arr) => {
      const share = i === arr.length - 1 ? total : Math.round(c.sqls * (0.10 + rng()*0.30));
      total -= share;
      return { persona: p, sqls: Math.max(0, share) };
    });
  }, [id]);

  // weekly trend
  const weeklyTrend = useMemoR(() => {
    const rng = seededRand(id + "-trend");
    return Array.from({length: 12}, () => Math.round(c.leads/12 * (0.6 + rng()*0.8)));
  }, [id]);

  // Sourced/influenced deals from this campaign
  const sourcedDeals = useMemoR(() => window.RD.DEALS.filter(d => d.campaign === c.name), [c.name]);
  const sourcedOpen = sourcedDeals.filter(d => !d.stage.startsWith("Closed"));
  const sourcedWon = sourcedDeals.filter(d => d.stage === "Closed Won");

  // signals — synth
  const signals = useMemoR(() => {
    const out = [];
    if (c.pipelineRatio < 3) out.push({ tone:"dn", txt:"Pipe ratio below 3× threshold — reallocate spend" });
    else if (c.pipelineRatio > 6) out.push({ tone:"up", txt:"Top quartile pipe ratio — scale spend" });
    if (c.cac > 150000) out.push({ tone:"dn", txt:"CAC > $150K — efficiency concern" });
    if (sourcedWon.length === 0 && c.ageDays > 60) out.push({ tone:"dn", txt:"No won deals after " + c.ageDays + "d — review messaging" });
    if (c.mqls / Math.max(1,c.leads) < 0.2) out.push({ tone:"fl", txt:"MQL conversion under 20% — list quality" });
    if (sourcedOpen.length > 5) out.push({ tone:"up", txt:sourcedOpen.length + " active deals — protect momentum" });
    if (out.length === 0) out.push({ tone:"up", txt:"Performance in line with target" });
    return out;
  }, [c, sourcedOpen, sourcedWon]);

  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{c.id}</span>
            <span className="tag b">{c.type}</span>
            <span className={"tag " + (c.status === "Active" ? "n" : c.status === "Paused" ? "w" : "c")}>{c.status}</span>
            <span className="tag b">{c.ageDays}d</span>
          </div>
          <div style={{fontSize:22, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{c.name}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>Owner <b>{c.ownerName}</b> · target <b>{window.RD.fmtMoneyShort(c.target)}</b> in pipeline</div>
        </div>
        <span className="btn primary" onClick={() => {
          setAIContext({ _label: c.name, campaign: c, sourcedDeals: sourcedDeals.length });
          setAI(true);
        }}>ASK CLAUDE ↗</span>
      </div>

      {/* Stat strip */}
      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="Spend" value={window.RD.fmtMoney(c.spend)}/>
        <StatBlock label="Pipeline" value={window.RD.fmtMoneyShort(c.oppsAmt)} tone="up"/>
        <StatBlock label="Won" value={window.RD.fmtMoneyShort(c.wonAmt)} tone="up"/>
        <StatBlock label="Pipe Ratio" value={c.pipelineRatio + "×"} tone={c.pipelineRatio >= 5 ? "up" : c.pipelineRatio >= 3 ? "fl" : "dn"} problem={isProblem} sub="target 3×"/>
        <StatBlock label="ROI" value={Math.round((c.wonAmt - c.spend) / Math.max(1,c.spend) * 100) + "%"} tone={c.wonAmt > c.spend ? "up" : "dn"}/>
        <StatBlock label="CAC" value={window.RD.fmtMoney(c.cac)}/>
        <StatBlock label="MQLs" value={c.mqls.toLocaleString()}/>
        <StatBlock label="SQLs" value={c.sqls.toLocaleString()}/>
      </div>

      <div className="deal-pop-body" style={{gridTemplateColumns:"1.1fr 1fr 320px"}}>
        {/* LEFT — Funnel + Trend */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">FUNNEL · LEADS → WON</div>
            <div className="deal-card-b" style={{padding:14}}>
              <CampaignFunnel leads={c.leads} mqls={c.mqls} sqls={c.sqls} oppsCount={c.oppsCount} wonCount={Math.round(c.wonAmt/Math.max(c.cac,1))}/>
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h"><span>LEAD VOLUME · 12W</span><span className="dim">avg {Math.round(weeklyTrend.reduce((a,b)=>a+b,0)/weeklyTrend.length)}/wk</span></div>
            <div className="deal-card-b" style={{padding:14}}>
              <MiniSpark data={weeklyTrend} w={420} h={64} color="var(--accent)"/>
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">CHANNEL MIX</div>
            <div className="deal-card-b" style={{padding:14}}>
              {channels.map(ch => (
                <div key={ch.name} className="ch-row">
                  <span className="ch-name">{ch.name}</span>
                  <div className="ch-track">
                    <div className="ch-fill" style={{width: (ch.leads / c.leads * 100) + "%"}}></div>
                  </div>
                  <span className="ch-leads mono-num">{ch.leads.toLocaleString()}</span>
                  <span className={"ch-cr mono-num " + (ch.cr >= 0.3 ? "up" : ch.cr >= 0.18 ? "fl" : "dn")}>
                    {Math.round(ch.cr*100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* MIDDLE — Personas + Sourced deals */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">CONVERTING PERSONAS · SQL</div>
            <div className="deal-card-b" style={{padding:14}}>
              {personas.map(p => (
                <div key={p.persona} className="ch-row">
                  <span className="ch-name">{p.persona}</span>
                  <div className="ch-track">
                    <div className="ch-fill" style={{width: (p.sqls / c.sqls * 100) + "%", background:"var(--b3)"}}></div>
                  </div>
                  <span className="ch-leads mono-num">{p.sqls}</span>
                  <span className="ch-cr dim mono-num">{Math.round(p.sqls/c.sqls*100)}%</span>
                </div>
              ))}
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">
              <span>SOURCED DEALS · {sourcedDeals.length}</span>
              <span className="dim mono-num">{window.RD.fmtMoneyShort(sourcedDeals.reduce((s,d) => s+d.amount, 0))}</span>
            </div>
            <div className="deal-card-b" style={{padding:0, maxHeight:240, overflow:"auto"}}>
              {sourcedDeals.length === 0 && <div className="dim" style={{padding:14, fontSize:11}}>No deals sourced yet.</div>}
              {sourcedDeals.length > 0 && (
                <table>
                  <thead><tr><th>Account</th><th>Stage</th><th style={{textAlign:"right"}}>Amount</th></tr></thead>
                  <tbody>
                    {sourcedDeals.sort((a,b) => b.amount - a.amount).map(d => (
                      <tr key={d.id} onClick={() => openPopout({kind:"deal", id:d.id})} style={{cursor:"pointer"}}>
                        <td><b>{d.account}</b></td>
                        <td><StageTag stage={d.stage}/></td>
                        <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT — Signals + actions */}
        <div className="deal-pop-r">
          <div className="deal-card">
            <div className="deal-card-h">SIGNALS</div>
            <div className="deal-card-b" style={{padding:"4px 0"}}>
              {signals.map((s, i) => (
                <div key={i} className={"signal-row " + s.tone} style={{padding:"6px 14px"}}>
                  <span className="signal-ico">{s.tone === "up" ? "▲" : s.tone === "fl" ? "—" : "▼"}</span>
                  <span className="signal-lbl">{s.txt}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="deal-card">
            <div className="deal-card-h">QUICK ACTIONS</div>
            <div className="deal-card-b" style={{padding:"10px 14px", display:"flex", flexDirection:"column", gap:6}}>
              <span className="btn" onClick={() => alert("DUPLICATE → not wired")}>DUPLICATE CAMPAIGN</span>
              <span className="btn" onClick={() => alert("REALLOCATE → not wired")}>REALLOCATE SPEND</span>
              <span className="btn" onClick={() => alert("PAUSE → not wired")} style={c.status === "Active" ? {borderColor:"var(--yellow)", color:"var(--yellow)"} : undefined}>
                {c.status === "Active" ? "PAUSE CAMPAIGN" : "RESUME"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CampaignFunnel({ leads, mqls, sqls, oppsCount, wonCount }) {
  const steps = [
    { label:"LEADS", v: leads, color:"var(--b1)" },
    { label:"MQL",   v: mqls, color:"var(--b2)" },
    { label:"SQL",   v: sqls, color:"var(--b3)" },
    { label:"OPP",   v: oppsCount, color:"var(--b4)" },
    { label:"WON",   v: wonCount, color:"var(--green)" }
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
            <span className="cmp-fn-conv">
              {i > 0 && <span className={conv >= 0.3 ? "up" : conv >= 0.15 ? "fl" : "dn"}>
                {Math.round(conv*100)}%
              </span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ==========================================================================
// REP POPOUT — rich
// ==========================================================================
function RepPopoutRich({ id }) {
  const { openPopout, setAIContext, setAI } = useApp();
  const rep = window.RD.findRep(id);
  if (!rep) return <div style={{padding:30}}>Rep not found.</div>;

  // FILTERS — time / segment / source
  const [tf, setTf] = useStateR("QTD");
  const [seg, setSeg] = useStateR("ALL");
  const [src, setSrc] = useStateR("ALL");

  // Apply filters to deals
  const allDeals = window.RD.dealsForRep(id);
  const deals = allDeals.filter(d => {
    if (seg !== "ALL" && d.segment !== seg) return false;
    if (src !== "ALL" && d.campaign !== src) return false;
    // time filter on closeDate / age
    if (tf === "WTD")  return d.ageDays <= 7  || d.stageAge <= 7;
    if (tf === "MTD")  return d.ageDays <= 30 || d.stageAge <= 30;
    if (tf === "QTD")  return true; // default · full set
    if (tf === "L90")  return d.ageDays <= 90;
    if (tf === "L12M") return d.ageDays <= 365;
    return true;
  });
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const openAmt = open.reduce((s, d) => s + d.amount, 0);
  const wonAmt = won.reduce((s, d) => s + d.amount, 0);
  const commitAmt = open.filter(d => d.forecast === "Commit").reduce((s,d) => s+d.amount, 0);
  const callable = rep.closedQ + commitAmt;
  const stalled = open.filter(d => d.riskScore > 70);
  const isProblem = rep.ramped && rep.attainmentQ < 0.55;

  // synthetic 8-quarter attainment history
  const attHistory = useMemoR(() => {
    const rng = seededRand(id + "-att");
    return Array.from({length: 8}, (_, i) => {
      const t = (i+1)/8;
      const base = rep.attainmentQ * (0.55 + t*0.5);
      return Math.max(0.2, base + (rng()-0.5) * 0.32);
    });
  }, [id, rep.attainmentQ]);

  // synthetic 13-week activity
  const actHistory = useMemoR(() => {
    const rng = seededRand(id + "-act");
    return Array.from({length:13}, (_,i) => Math.round((rep.activitiesWk * 0.6) + rng() * rep.activitiesWk * 0.6));
  }, [id, rep.activitiesWk]);

  // synthetic 13-week pipeline-gen
  const pipeHistory = useMemoR(() => {
    const rng = seededRand(id + "-pipe");
    return Array.from({length:13}, () => Math.round(rep.quotaQ/13 * (0.5 + rng()*1.6)));
  }, [id, rep.quotaQ]);

  // synthetic 13-week win rate
  const wrHistory = useMemoR(() => {
    const rng = seededRand(id + "-wr");
    return Array.from({length:13}, () => Math.max(0.05, rep.winRate + (rng()-0.5) * 0.18));
  }, [id, rep.winRate]);

  // benchmarks — team avg
  const team = window.RD.REPS;
  const benchmark = {
    attainment: team.reduce((s,r) => s+r.attainmentQ, 0) / team.length,
    cov: team.reduce((s,r) => s+r.pipelineCoverage, 0) / team.length,
    winRate: team.reduce((s,r) => s+r.winRate, 0) / team.length,
    cycle: team.reduce((s,r) => s+r.cycleAvg, 0) / team.length,
    actsWk: team.reduce((s,r) => s+r.activitiesWk, 0) / team.length,
    mtgsWk: team.reduce((s,r) => s+r.meetingsWk, 0) / team.length
  };

  // funnel: open by stage
  const funnelCounts = ["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won"].map(s => ({
    stage: s, n: deals.filter(d => d.stage === s).length, amt: deals.filter(d => d.stage === s).reduce((s2,d) => s2+d.amount, 0)
  }));

  // Red flags
  const flags = [];
  if (rep.attainmentQ < 0.55 && rep.ramped) flags.push({ tone:"dn", txt:"Below 55% attainment · ramped" });
  if (rep.pipelineCoverage < 2.5) flags.push({ tone:"dn", txt:"Coverage " + rep.pipelineCoverage + "× — under 3× target" });
  if (rep.lastWonDays > 45) flags.push({ tone:"dn", txt:rep.lastWonDays + "d since last win" });
  if (stalled.length > 3) flags.push({ tone:"fl", txt:stalled.length + " stalled deals · risk > 70" });
  if (rep.winRate < benchmark.winRate * 0.7) flags.push({ tone:"fl", txt:"Win rate " + Math.round(rep.winRate*100) + "% vs team " + Math.round(benchmark.winRate*100) + "%" });
  if (rep.activitiesWk < benchmark.actsWk * 0.7) flags.push({ tone:"fl", txt:"Activity below team — " + rep.activitiesWk + "/wk" });
  if (flags.length === 0) flags.push({ tone:"up", txt:"✓ All indicators within team band" });

  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6, flexWrap:"wrap"}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{rep.id} · @{rep.handle}</span>
            <span className="tag b">{rep.pod}</span>
            <span className="tag b">{rep.segment}</span>
            <span className="tag b">{rep.region}</span>
            {rep.ramped ? <span className="tag n">RAMPED</span> : <span className="tag w">RAMPING · {rep.tenure}y</span>}
          </div>
          <div style={{fontSize:24, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{rep.name}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>{rep.tenure}y tenure · {deals.length} deals owned · last won {rep.lastWonDays}d ago</div>
        </div>
        <span className="btn primary" onClick={() => {
          setAIContext({ _label: rep.name + " · 1:1 prep",
            rep: { name:rep.name, pod:rep.pod, attainment:rep.attainmentQ, quota:rep.quotaQ, closed:rep.closedQ, coverage:rep.pipelineCoverage, winRate:rep.winRate, deals: open.length, stalled: stalled.length }});
          setAI(true);
        }}>1:1 PREP w/ CLAUDE ↗</span>
      </div>

      {/* Stat strip */}
      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="Quota Q" value={window.RD.fmtMoneyShort(rep.quotaQ)}/>
        <StatBlock label="Closed Q" value={window.RD.fmtMoneyShort(rep.closedQ)} tone="up"/>
        <StatBlock label="Attainment" value={Math.round(rep.attainmentQ * 100) + "%"} tone={rep.attainmentQ >= 1 ? "up" : rep.attainmentQ >= 0.55 ? "fl" : "dn"} problem={isProblem}/>
        <StatBlock label="Callable" value={window.RD.fmtMoneyShort(callable)} sub="cl + cmt"/>
        <StatBlock label="Pipe Cov" value={rep.pipelineCoverage + "×"} tone={rep.pipelineCoverage > 3 ? "up" : "fl"}/>
        <StatBlock label="Win Rate" value={Math.round(rep.winRate * 100) + "%"} sub={"team " + Math.round(benchmark.winRate*100) + "%"} tone={rep.winRate >= benchmark.winRate ? "up" : "fl"}/>
        <StatBlock label="Cycle" value={rep.cycleAvg + "d"} sub={"team " + Math.round(benchmark.cycle) + "d"}/>
      </div>

      {/* Filters */}
      <div className="rep-filters">
        <span className="rep-filter-lbl">TIME</span>
        {["WTD","MTD","QTD","L90","L12M"].map(x => (
          <Chip key={x} on={tf===x} onClick={() => setTf(x)}>{x}</Chip>
        ))}
        <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
        <span className="rep-filter-lbl">SEG</span>
        {["ALL","ENT","MM","SMB"].map(x => (
          <Chip key={x} on={seg===x} onClick={() => setSeg(x)}>{x}</Chip>
        ))}
        <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
        <span className="rep-filter-lbl">SOURCE</span>
        <select value={src} onChange={e => setSrc(e.target.value)} style={{background:"var(--panel)", color:"var(--text)", border:"1px solid var(--hair-2)", padding:"3px 6px", fontFamily:"inherit", fontSize:10}}>
          <option value="ALL">ALL CAMPAIGNS</option>
          {[...new Set(allDeals.map(d => d.campaign))].sort().map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <span style={{flex:1}}></span>
        <span className="dim" style={{fontSize:10}}>{deals.length} of {allDeals.length} deals</span>
      </div>

      <div className="deal-pop-body" style={{gridTemplateColumns:"1fr 1fr 280px"}}>
        {/* LEFT — Charts + Benchmarks */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="rep-charts">
            <div className="rep-chart">
              <div className="rep-chart-h">ATTAINMENT · 8Q</div>
              <BarSeries data={attHistory} target={1.0} valueFmt={v => Math.round(v*100)+"%"} positiveAbove={1.0}/>
            </div>
            <div className="rep-chart">
              <div className="rep-chart-h">ACTIVITY · 13W</div>
              <MiniSpark data={actHistory} w={300} h={64} color="var(--accent)"/>
              <div className="rep-chart-foot">avg <b>{Math.round(actHistory.reduce((a,b)=>a+b,0)/actHistory.length)}</b>/wk · team <b>{Math.round(benchmark.actsWk)}</b></div>
            </div>
            <div className="rep-chart">
              <div className="rep-chart-h">PIPE GEN · 13W</div>
              <MiniSpark data={pipeHistory} w={300} h={64} color="var(--green)"/>
              <div className="rep-chart-foot">total <b>{window.RD.fmtMoneyShort(pipeHistory.reduce((a,b)=>a+b,0))}</b></div>
            </div>
            <div className="rep-chart">
              <div className="rep-chart-h">WIN RATE · 13W</div>
              <MiniSpark data={wrHistory.map(v => v*100)} w={300} h={64} color="var(--b3)"/>
              <div className="rep-chart-foot">avg <b>{Math.round(wrHistory.reduce((a,b)=>a+b,0)/wrHistory.length*100)}%</b> · team <b>{Math.round(benchmark.winRate*100)}%</b></div>
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">BENCHMARKS vs TEAM</div>
            <div className="deal-card-b" style={{padding:14}}>
              <BenchBar label="Attainment" v={rep.attainmentQ*100} bench={benchmark.attainment*100} unit="%"/>
              <BenchBar label="Coverage" v={rep.pipelineCoverage} bench={benchmark.cov} unit="×"/>
              <BenchBar label="Win Rate" v={rep.winRate*100} bench={benchmark.winRate*100} unit="%"/>
              <BenchBar label="Cycle Days" v={rep.cycleAvg} bench={benchmark.cycle} unit="d" lowerBetter/>
              <BenchBar label="Activities/wk" v={rep.activitiesWk} bench={benchmark.actsWk} unit=""/>
              <BenchBar label="Meetings/wk" v={rep.meetingsWk} bench={benchmark.mtgsWk} unit=""/>
            </div>
          </div>
        </div>

        {/* MIDDLE — Funnel + Deals */}
        <div className="deal-pop-l" style={{borderRight:"1px solid var(--hair-2)"}}>
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">PERSONAL FUNNEL · ALL TIME</div>
            <div className="deal-card-b" style={{padding:14}}>
              <RepFunnel counts={funnelCounts} won={won.length} lost={lost.length} repId={id}/>
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h"><span>OPEN DEALS · {open.length}</span><span className="dim mono-num">{window.RD.fmtMoneyShort(openAmt)}</span></div>
            <div className="deal-card-b" style={{padding:0, maxHeight:320, overflow:"auto"}}>
              <table>
                <thead><tr>
                  <th>Account</th><th>Stage</th><th>FCST</th>
                  <th style={{textAlign:"right"}}>Amount</th><th>Close</th><th>R</th>
                </tr></thead>
                <tbody>
                  {open.sort((a,b) => b.amount - a.amount).map(d => (
                    <tr key={d.id} onClick={() => openPopout({kind:"deal", id:d.id})} style={{cursor:"pointer"}}>
                      <td>{d.account}</td>
                      <td><StageTag stage={d.stage}/></td>
                      <td><FcstTag f={d.forecast}/></td>
                      <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                      <td className="dim mono-num">{d.closeDate}</td>
                      <td><RiskCell score={d.riskScore}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT — Red flags + Coaching */}
        <div className="deal-pop-r">
          <div className="deal-card">
            <div className="deal-card-h">RED FLAGS / SIGNALS</div>
            <div className="deal-card-b" style={{padding:"4px 0"}}>
              {flags.map((f, i) => (
                <div key={i} className={"signal-row " + f.tone} style={{padding:"7px 14px"}}>
                  <span className="signal-ico">{f.tone === "up" ? "✓" : f.tone === "fl" ? "—" : "▼"}</span>
                  <span className="signal-lbl">{f.txt}</span>
                </div>
              ))}
            </div>
          </div>
          {stalled.length > 0 && (
            <div className="deal-card risk-card">
              <div className="deal-card-h"><span className="problem-dot"></span>STALLED · {stalled.length}</div>
              <div className="deal-card-b" style={{padding:"4px 0", maxHeight:200, overflow:"auto"}}>
                {stalled.slice(0,6).map(d => (
                  <div key={d.id} className="stalled-row" onClick={() => openPopout({kind:"deal", id:d.id})}>
                    <span className="stalled-acct"><b>{d.account}</b></span>
                    <span className="stalled-amt mono-num">{window.RD.fmtMoneyShort(d.amount)}</span>
                    <span className="stalled-risk dn mono-num">{d.riskScore}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="deal-card">
            <div className="deal-card-h">CADENCE</div>
            <div className="deal-card-b" style={{fontSize:11, lineHeight:1.8, padding:14}}>
              <MetaRow k="Activities/wk" v={rep.activitiesWk}/>
              <MetaRow k="Meetings/wk" v={rep.meetingsWk}/>
              <MetaRow k="Last Won" v={rep.lastWonDays + "d ago"}/>
              <MetaRow k="Ramped" v={rep.ramped ? "✓" : "—"}/>
            </div>
          </div>
          <RepSuccessAnalysis rep={rep} deals={allDeals} benchmark={benchmark}/>
        </div>
      </div>
    </div>
  );
}

function BenchBar({ label, v, bench, unit, lowerBetter }) {
  const max = Math.max(v, bench) * 1.3;
  const better = lowerBetter ? v < bench : v > bench;
  const tone = better ? "up" : (Math.abs(v - bench) / Math.max(1,bench) < 0.1) ? "fl" : "dn";
  return (
    <div className="bench-row">
      <span className="bench-lbl">{label}</span>
      <div className="bench-track">
        <div className="bench-fill" style={{width: (v/max)*100 + "%", background: tone === "up" ? "var(--green)" : tone === "fl" ? "var(--yellow)" : "var(--red)"}}></div>
        <div className="bench-mark" style={{left: (bench/max)*100 + "%"}}></div>
      </div>
      <span className={"bench-v mono-num " + tone}>{v.toFixed(unit === "×" ? 1 : 0)}{unit}</span>
      <span className="bench-bench dim mono-num">vs {bench.toFixed(unit === "×" ? 1 : 0)}{unit}</span>
    </div>
  );
}

function RepFunnel({ counts, won, lost, repId }) {
  const { openPopout } = window.useApp();
  const top = Math.max(...counts.map(c => c.n));
  return (
    <div className="rep-funnel">
      {counts.map((c, i) => {
        const prev = i > 0 ? counts[i-1].n : null;
        const conv = prev ? c.n / prev : null;
        return (
          <div key={c.stage} className="rep-fn-row drillable"
               onClick={() => {
                 if (c.n === 0) return;
                 // Drill into deals for this rep in this stage
                 if (repId) {
                   const spec = {
                     kind: "REP+STAGE",
                     title: c.stage + " deals",
                     sub: "owned by this rep · in this stage",
                     totalLabel: "Total $",
                     totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
                     columns: ["Account","Fcst","Close","Amount","Risk"],
                     rows: () => window.RD.dealsForRep(repId).filter(d => d.stage === c.stage),
                     render: d => [<b key="a">{d.account}</b>, <window.FcstTag key="f" f={d.forecast}/>, <span key="c" className="dim mono-num">{d.closeDate}</span>, <span key="m" className="mono-num">{window.RD.fmtMoney(d.amount)}</span>, <window.RiskCell key="r" score={d.riskScore}/>],
                     rowKey: d => d.id,
                     open: (d, p) => p({kind:"deal", id:d.id})
                   };
                   openPopout({kind:"drill", spec});
                 }
               }}
               style={{cursor: c.n > 0 ? "pointer" : "default"}}>
            <span className="rep-fn-l">{c.stage}</span>
            <div className="rep-fn-bar" style={{width: (10 + c.n/Math.max(1,top)*90) + "%", background: c.stage === "Closed Won" ? "var(--green)" : "var(--accent)"}}>
              <span className="rep-fn-n">{c.n}</span>
            </div>
            <span className="rep-fn-amt mono-num dim">{window.RD.fmtMoneyShort(c.amt)}</span>
            <span className="rep-fn-conv">{conv != null ? <span className={conv >= 0.5 ? "up" : conv >= 0.25 ? "fl" : "dn"}>{Math.round(conv*100)}%</span> : ""}</span>
          </div>
        );
      })}
      <div className="rep-fn-summary">
        <span><b className="up mono-num">{won}</b> won</span>
        <span className="dim">·</span>
        <span><b className="dn mono-num">{lost}</b> lost</span>
        <span className="dim">·</span>
        <span>win rate <b className="mono-num">{Math.round(won/Math.max(1,won+lost)*100)}%</b></span>
      </div>
    </div>
  );
}

// Simple bar-series chart for attainment quarters
function BarSeries({ data, target, valueFmt, positiveAbove }) {
  const max = Math.max(...data, target || 0) * 1.1;
  return (
    <div className="bar-series">
      {data.map((v, i) => {
        const h = (v / max) * 100;
        const ok = positiveAbove ? v >= positiveAbove : true;
        return (
          <div key={i} className="bar-series-col">
            <div className="bar-series-val">{valueFmt ? valueFmt(v) : v}</div>
            <div className="bar-series-bar" style={{height: h + "%", background: ok ? "var(--green)" : "var(--yellow)"}}></div>
            <div className="bar-series-l">Q{8-i}</div>
          </div>
        );
      }).reverse()}
      {target != null && <div className="bar-series-tline" style={{bottom: (target/max)*100 + "%"}}></div>}
    </div>
  );
}

// Override the dispatcher's popouts via Object.assign so React picks up the rich versions
Object.assign(window, {
  AccountPopout: AccountPopoutRich,
  CampaignPopout: CampaignPopoutRich,
  RepPopout: RepPopoutRich
});

// ==========================================================================
// REP SUCCESS ANALYSIS — what's making them win (or not)
// ==========================================================================
function RepSuccessAnalysis({ rep, deals, benchmark }) {
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const teamWR = benchmark.winRate;

  // Cohort win-rate analysis
  const bySegment = ["ENT","MM","SMB"].map(s => {
    const w = won.filter(d => d.segment === s).length;
    const l = lost.filter(d => d.segment === s).length;
    return { key: s, won: w, lost: l, total: w+l, wr: (w+l) ? w/(w+l) : 0 };
  }).filter(c => c.total > 0);
  const byCampaign = [...new Set(deals.map(d => d.campaign))].map(c => {
    const w = won.filter(d => d.campaign === c).length;
    const l = lost.filter(d => d.campaign === c).length;
    return { key: c, won: w, lost: l, total: w+l, wr: (w+l) ? w/(w+l) : 0 };
  }).filter(c => c.total >= 2).sort((a,b) => b.wr - a.wr);
  const byVertical = [...new Set(deals.map(d => d.vertical))].map(v => {
    const w = won.filter(d => d.vertical === v).length;
    const l = lost.filter(d => d.vertical === v).length;
    return { key: v, won: w, lost: l, total: w+l, wr: (w+l) ? w/(w+l) : 0 };
  }).filter(c => c.total >= 2).sort((a,b) => b.wr - a.wr);
  const byCompetitor = [...new Set(deals.map(d => d.competitor).filter(Boolean))].map(c => {
    const w = won.filter(d => d.competitor === c).length;
    const l = lost.filter(d => d.competitor === c).length;
    return { key: c, won: w, lost: l, total: w+l, wr: (w+l) ? w/(w+l) : 0 };
  }).filter(c => c.total >= 1).sort((a,b) => b.wr - a.wr);

  // What's working / not working
  const findings = [];
  // Best cohorts
  if (bySegment.length > 0) {
    const best = bySegment[0];
    if (best.wr > teamWR + 0.10) findings.push({ tone:"up", label:"BEST SEG", detail:best.key + " · " + Math.round(best.wr*100) + "% WR · " + best.won + "/" + best.total, score: Math.round(best.wr*100) });
  }
  if (byCampaign.length > 0) {
    const best = byCampaign[0];
    if (best.wr > 0.3) findings.push({ tone:"up", label:"BEST SRC", detail:best.key.slice(0, 32) + " · " + Math.round(best.wr*100) + "% WR", score: Math.round(best.wr*100) });
  }
  if (byVertical.length > 0) {
    const best = byVertical[0];
    if (best.wr > teamWR + 0.08) findings.push({ tone:"up", label:"BEST VERT", detail:best.key + " · " + Math.round(best.wr*100) + "% WR", score: Math.round(best.wr*100) });
  }
  // Avg ASP comparison
  const avgWonAmt = won.length ? won.reduce((s,d) => s+d.amount, 0)/won.length : 0;
  const teamAvgWonAmt = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) / Math.max(1, window.RD.DEALS.filter(d => d.stage === "Closed Won").length);
  if (avgWonAmt > teamAvgWonAmt * 1.15) findings.push({ tone:"up", label:"BIG DEALS", detail:"ASP " + window.RD.fmtMoneyShort(avgWonAmt) + " vs team " + window.RD.fmtMoneyShort(teamAvgWonAmt), score: Math.round(avgWonAmt/teamAvgWonAmt*100) });
  else if (avgWonAmt < teamAvgWonAmt * 0.7) findings.push({ tone:"fl", label:"LOW ASP", detail:"ASP " + window.RD.fmtMoneyShort(avgWonAmt) + " vs team " + window.RD.fmtMoneyShort(teamAvgWonAmt), score: Math.round(avgWonAmt/teamAvgWonAmt*100) });

  // Worst patterns
  if (bySegment.length > 1) {
    const worst = bySegment.sort((a,b) => a.wr - b.wr)[0];
    if (worst.wr < teamWR - 0.10 && worst.total >= 3) findings.push({ tone:"dn", label:"WEAK SEG", detail:worst.key + " · " + Math.round(worst.wr*100) + "% WR · " + worst.lost + " lost", score: Math.round(worst.wr*100) });
  }
  if (byCompetitor.length > 0) {
    const worst = byCompetitor.filter(c => c.wr < 0.3).sort((a,b) => a.wr - b.wr)[0];
    if (worst && worst.total >= 1) findings.push({ tone:"dn", label:"LOSES TO", detail:worst.key + " · " + Math.round(worst.wr*100) + "% WR", score: Math.round(worst.wr*100) });
  }
  if (rep.cycleAvg > benchmark.cycle * 1.2) findings.push({ tone:"fl", label:"SLOW", detail:"Cycle " + rep.cycleAvg + "d vs team " + Math.round(benchmark.cycle) + "d · push close plans", score: rep.cycleAvg });
  if (rep.pipelineCoverage < 2.5) findings.push({ tone:"dn", label:"LOW COV", detail:"Coverage " + rep.pipelineCoverage + "× — needs pipe gen", score: rep.pipelineCoverage * 100 });

  // Sort by tone
  findings.sort((a,b) => a.tone === b.tone ? 0 : a.tone === "up" ? -1 : a.tone === "dn" ? 1 : 0);

  if (findings.length === 0) {
    findings.push({ tone:"fl", label:"INSUFFICIENT", detail:"Need 3+ closed deals to detect patterns", score: deals.length });
  }

  return (
    <div className="deal-card rep-success-card">
      <div className="deal-card-h">SUCCESS ANALYSIS · WHY?</div>
      <div className="deal-card-b" style={{padding:"6px 14px 12px"}}>
        {findings.slice(0, 6).map((f, i) => (
          <div key={i} className="success-row">
            <span className={"success-tag " + f.tone}>{f.label}</span>
            <span className="success-detail">{f.detail}</span>
            <span className={"success-score " + f.tone}>{typeof f.score === "number" ? Math.round(f.score) : f.score}</span>
          </div>
        ))}
        <div style={{marginTop:8, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10, color:"var(--muted)", lineHeight:1.5}}>
          {findings.filter(f => f.tone === "up").length >= 2 ? "Pattern: doubling down on best cohorts could lift WR " + (Math.round((findings[0].score - teamWR*100)) || 5) + "pt." :
           findings.some(f => f.tone === "dn") ? "Pattern: " + findings.find(f => f.tone==="dn")?.label.toLowerCase() + " is the biggest drag. Focus coaching here." :
           "Mixed signals · need more closed-won volume to fingerprint."}
        </div>
      </div>
    </div>
  );
}
window.RepSuccessAnalysis = RepSuccessAnalysis;

// ==========================================================================
// DEAL VALUATION — Claude's trend vs the rep's amount, with rationale
// ==========================================================================
function DealValuation({ deal, acct }) {
  // Build a deterministic adjustment based on signals
  const r = (s) => { let x = 0; for (let i = 0; i < s.length; i++) x = (x*31 + s.charCodeAt(i)) | 0; return (Math.abs(x % 1000) / 1000); };
  const seed = r(deal.id);

  // Adjustments
  let adj = 1.0;
  const reasons = [];
  // Risk
  if (deal.riskScore > 70) { adj *= 0.75; reasons.push({ tone:"dn", txt:"risk " + deal.riskScore + " → ~25% haircut on close probability" }); }
  else if (deal.riskScore > 40) { adj *= 0.88; reasons.push({ tone:"fl", txt:"moderate risk → 12% conservative trim" }); }
  // Multi-thread
  if (deal.multiThread < 3) { adj *= 0.88; reasons.push({ tone:"fl", txt:"only " + deal.multiThread + " contacts threaded — single-threaded deals close 38% less" }); }
  else if (deal.multiThread >= 5) { adj *= 1.05; reasons.push({ tone:"up", txt:deal.multiThread + " contacts — multi-thread strength" }); }
  // Stage age
  if (deal.stageAge > 40) { adj *= 0.85; reasons.push({ tone:"dn", txt:"stage age " + deal.stageAge + "d — log-jam pattern" }); }
  // Competitor
  if (deal.competitor) { adj *= 0.92; reasons.push({ tone:"fl", txt:"competitive vs " + deal.competitor + " — discount risk" }); }
  // Verbal received
  if (deal.stage === "Verbal") { adj *= 1.08; reasons.push({ tone:"up", txt:"verbal received → upward bias on close" }); }
  // Activity recency
  if (deal.lastActivity > 14) { adj *= 0.88; reasons.push({ tone:"dn", txt:"silent " + deal.lastActivity + "d — sponsor silence often precedes slip" }); }
  // Slipped before
  if (deal.slippedQ) { adj *= 0.82; reasons.push({ tone:"dn", txt:"slipped from prior Q — 2nd slip risk elevated" }); }
  // Big segment / ENT premium
  if (deal.segment === "ENT" && deal.amount >= 500000) { adj *= 1.03; reasons.push({ tone:"up", txt:"ENT whale · expansion tail often pulls amount up" }); }

  // synth seed noise
  adj *= (0.95 + seed * 0.10);

  const repAmt = deal.amount;
  const claudeAmt = Math.round(repAmt * adj);
  const deltaPct = (claudeAmt - repAmt) / repAmt;
  const deltaTone = Math.abs(deltaPct) < 0.05 ? "fl" : claudeAmt > repAmt ? "up" : "dn";

  // 8-week projection — rep flat, Claude curving toward adjusted value
  const projection = useMemoR(() => {
    return Array.from({length: 12}, (_, i) => {
      const t = i / 11;
      return {
        wk: i,
        rep: repAmt,
        claude: i < 4 ? repAmt : repAmt + (claudeAmt - repAmt) * Math.min(1, (i - 3) / 4)
      };
    });
  }, [deal.id, repAmt, claudeAmt]);

  const w = 540, h = 110, pad = { l: 6, r: 6, t: 6, b: 6 };
  const allVals = projection.flatMap(p => [p.rep, p.claude]);
  const maxV = Math.max(...allVals) * 1.1;
  const minV = Math.min(...allVals) * 0.85;
  const xOf = (i) => pad.l + (i / (projection.length-1)) * (w - pad.l - pad.r);
  const yOf = (v) => pad.t + (1 - (v - minV)/(maxV - minV)) * (h - pad.t - pad.b);
  const repPts = projection.map((p, i) => xOf(i) + "," + yOf(p.rep)).join(" ");
  const claudePts = projection.map((p, i) => xOf(i) + "," + yOf(p.claude)).join(" ");

  return (
    <div className="deal-card val-card">
      <div className="deal-card-h">
        <span>CLAUDE VALUATION · vs REP AMOUNT</span>
        <span className="dim" style={{fontSize:9}}>signal-adjusted projection</span>
      </div>
      <div className="deal-card-b" style={{padding:14}}>
        <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:10}}>
          <div>
            <div className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700}}>REP $</div>
            <div className="mono-num" style={{fontSize:18, fontWeight:800}}>{window.RD.fmtMoneyShort(repAmt)}</div>
          </div>
          <div>
            <div className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700}}>CLAUDE $</div>
            <div className={"mono-num " + deltaTone} style={{fontSize:18, fontWeight:800}}>{window.RD.fmtMoneyShort(claudeAmt)}</div>
          </div>
          <div>
            <div className="dim" style={{fontSize:9, letterSpacing:".12em", fontWeight:700}}>DELTA</div>
            <div className={"mono-num " + deltaTone} style={{fontSize:18, fontWeight:800}}>{deltaPct >= 0 ? "+" : ""}{Math.round(deltaPct*100)}%</div>
          </div>
        </div>
        <svg className="val-chart" viewBox={"0 0 " + w + " " + h} style={{width:"100%", height:120, display:"block"}}>
          {/* gridlines */}
          {[0,1,2,3].map(i => {
            const y = pad.t + (i/3) * (h - pad.t - pad.b);
            return <line key={i} x1={pad.l} x2={w-pad.r} y1={y} y2={y} stroke="var(--hair)" strokeDasharray="2 4"/>;
          })}
          {/* rep flat line */}
          <polyline points={repPts} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 3"/>
          {/* claude line */}
          <polyline points={claudePts} fill="none" stroke={deltaTone === "up" ? "var(--green)" : deltaTone === "dn" ? "var(--red)" : "var(--yellow)"} strokeWidth="2.5"/>
          {/* end points */}
          <circle cx={xOf(projection.length-1)} cy={yOf(repAmt)} r="4" fill="var(--accent)"/>
          <circle cx={xOf(projection.length-1)} cy={yOf(claudeAmt)} r="4" fill={deltaTone === "up" ? "var(--green)" : deltaTone === "dn" ? "var(--red)" : "var(--yellow)"}/>
        </svg>
        <div className="val-legend">
          <span><span className="val-legend-sw" style={{background:"var(--accent)"}}></span><b>REP · {window.RD.fmtMoneyShort(repAmt)}</b> (CRM value)</span>
          <span><span className="val-legend-sw" style={{background: deltaTone === "up" ? "var(--green)" : deltaTone === "dn" ? "var(--red)" : "var(--yellow)"}}></span><b>CLAUDE · {window.RD.fmtMoneyShort(claudeAmt)}</b> (signal-adjusted)</span>
        </div>
        <div className="val-delta">
          <div className="val-delta-h">RATIONALE · {reasons.length} signal{reasons.length !== 1 ? "s" : ""} adjusted</div>
          {reasons.map((r, i) => (
            <div key={i} className={"signal-row " + r.tone} style={{padding:"4px 0", borderBottom:"none"}}>
              <span className="signal-ico" style={{width:12, fontSize:11}}>{r.tone === "up" ? "▲" : r.tone === "dn" ? "▼" : "—"}</span>
              <span style={{fontSize:10.5}}>{r.txt}</span>
            </div>
          ))}
          {reasons.length === 0 && <div className="dim" style={{fontSize:10.5}}>No strong adjusters · rep amount looks well-calibrated.</div>}
        </div>
      </div>
    </div>
  );
}
window.DealValuation = DealValuation;

// ==========================================================================
// DEAL AI SCORE — multi-factor scoring with rationale
// ==========================================================================
function DealAIScore({ deal, acct }) {
  // Compute a synthetic AI score and break down by factor
  const factors = [];

  // 1. Rep history
  const rep = window.RD.findRep(deal.ownerId);
  if (rep) {
    const repFactor = rep.winRate * (rep.ramped ? 1 : 0.7) * (rep.attainmentQ >= 0.55 ? 1.1 : 0.85);
    factors.push({
      label: "REP HISTORY",
      score: Math.round(repFactor * 100),
      detail: rep.name + " · WR " + Math.round(rep.winRate*100) + "% · att " + Math.round(rep.attainmentQ*100) + "%",
      weight: 0.18
    });
  }
  // 2. Industry / vertical fit
  const verticalWins = window.RD.DEALS.filter(d => d.stage === "Closed Won" && d.vertical === deal.vertical).length;
  const verticalAll  = window.RD.DEALS.filter(d => d.vertical === deal.vertical).length;
  const vertRate = verticalAll ? verticalWins / verticalAll : 0.2;
  factors.push({
    label: "VERTICAL",
    score: Math.round(vertRate * 250),
    detail: deal.vertical + " · " + verticalWins + "/" + verticalAll + " won historically",
    weight: 0.14
  });
  // 3. ICP segment
  const segScore = deal.segment === "ENT" ? 85 : deal.segment === "MM" ? 72 : 55;
  factors.push({
    label: "ICP / SEGMENT",
    score: segScore,
    detail: deal.segment + " · " + deal.region + (acct ? " · " + acct.employees.toLocaleString() + " emp" : ""),
    weight: 0.12
  });
  // 4. Source / campaign attribution
  const camp = window.RD.CAMPAIGNS.find(c => c.name === deal.campaign);
  const sourceScore = camp ? Math.min(95, Math.round((camp.pipelineRatio / 8) * 100)) : 55;
  factors.push({
    label: "SOURCE",
    score: sourceScore,
    detail: deal.campaign + (camp ? " · " + camp.pipelineRatio + "× pipe ratio" : ""),
    weight: 0.10
  });
  // 5. Engagement signals
  const engScore = Math.min(95, Math.round((deal.meetings * 4 + deal.multiThread * 10 + (30 - Math.min(30, deal.lastActivity)))));
  factors.push({
    label: "ENGAGEMENT",
    score: engScore,
    detail: deal.meetings + " mtg · " + deal.multiThread + " threads · last " + deal.lastActivity + "d",
    weight: 0.18
  });
  // 6. Risk signal (inverse)
  factors.push({
    label: "RISK SIGNAL",
    score: 100 - deal.riskScore,
    detail: deal.riskFactors.length + " flags" + (deal.riskFactors[0] ? " · " + deal.riskFactors[0] : ""),
    weight: 0.18,
    inverse: true
  });
  // 7. Forecast stage
  const stageScore = Math.round(deal.probability * 100);
  factors.push({
    label: "STAGE / PROB",
    score: stageScore,
    detail: deal.stage + " · " + Math.round(deal.probability*100) + "% prob · " + deal.stageAge + "d in stage",
    weight: 0.10
  });

  // Weighted composite
  const compositeRaw = factors.reduce((s, f) => s + (f.score * f.weight), 0);
  const composite = Math.max(5, Math.min(95, Math.round(compositeRaw)));

  // Recommendation tier
  const tier = composite >= 75 ? { label:"LIKELY", tone:"up", color:"var(--green)" }
             : composite >= 50 ? { label:"WATCH", tone:"fl", color:"var(--yellow)" }
             : { label:"AT RISK", tone:"dn", color:"var(--red)" };

  // Rationale text
  const top = [...factors].sort((a,b) => b.score - a.score)[0];
  const bot = [...factors].sort((a,b) => a.score - b.score)[0];
  const rationale = "DRIVERS: " + top.label.toLowerCase() + " (" + top.score + ") boosts confidence; " + bot.label.toLowerCase() + " (" + bot.score + ") drags it. " +
    (deal.riskScore > 70 ? "Stage age and risk signals dominate." :
     deal.multiThread < 3 ? "Thread coverage thin — single-threaded deals close 38% less." :
     composite >= 75 ? "All factors in band; protect close path." :
     "Mixed signals — needs explicit close plan in next 7d.");

  return (
    <div className={"deal-card ai-score-card ai-tier-" + tier.tone}>
      <div className="deal-card-h">
        <span>AI DEAL SCORE</span>
        <span className="dim" style={{fontWeight:500, fontSize:9}}>7 factors · weighted</span>
      </div>
      <div className="deal-card-b" style={{padding:"12px 14px"}}>
        <div className="ai-score-head">
          <div className={"ai-score-num " + tier.tone}>{composite}</div>
          <div className="ai-score-meta">
            <div className={"ai-score-tier " + tier.tone}>{tier.label}</div>
            <div className="ai-score-sub">composite · 0-100</div>
          </div>
          <div className="ai-score-bar">
            <div className="ai-score-bar-track">
              <div className="ai-score-bar-fill" style={{width: composite + "%", background: tier.color}}></div>
              {[30, 50, 75].map(t => (
                <div key={t} className="ai-score-bar-tick" style={{left: t + "%"}}></div>
              ))}
            </div>
            <div className="ai-score-bar-foot">
              <span style={{color:"var(--red)"}}>0</span>
              <span style={{color:"var(--yellow)"}}>50</span>
              <span style={{color:"var(--green)"}}>100</span>
            </div>
          </div>
        </div>
        <div className="ai-factors">
          {factors.map(f => {
            const tone = f.score >= 70 ? "up" : f.score >= 45 ? "fl" : "dn";
            return (
              <div key={f.label} className="ai-factor-row">
                <span className="ai-factor-lbl">{f.label}</span>
                <div className="ai-factor-track">
                  <div className="ai-factor-fill" style={{
                    width: Math.min(100, f.score) + "%",
                    background: tone === "up" ? "var(--green)" : tone === "fl" ? "var(--yellow)" : "var(--red)"
                  }}></div>
                </div>
                <span className={"ai-factor-score mono-num " + tone}>{f.score}</span>
                <span className="ai-factor-wt dim mono-num">{Math.round(f.weight*100)}%</span>
                <span className="ai-factor-detail muted">{f.detail}</span>
              </div>
            );
          })}
        </div>
        <div className="ai-rationale">
          <div className="ai-rationale-h">RATIONALE</div>
          <div className="ai-rationale-body">{rationale}</div>
        </div>
      </div>
    </div>
  );
}

window.DealAIScore = DealAIScore;
