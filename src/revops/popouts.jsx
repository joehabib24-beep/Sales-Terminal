/* =========================================================================
   POPOUTS — DealPopout (rich), Account, Rep, Renewal, Campaign
   Frosted backdrop is provided by chrome's PopoutShell
   ========================================================================= */

const { useState, useMemo, useRef, useEffect } = React;

// ---------- shared helpers ----------
function StatBlock({ label, value, sub, tone, problem }) {
  return (
    <div className={"statblock" + (problem ? " problem" : "")} style={{
      padding:"10px 14px",
      borderRight:"1px solid var(--hair)",
      flex:1, minWidth:0
    }}>
      <div className="bigstat-l">{label}</div>
      <div className={"bigstat " + (tone || "")}>{value}</div>
      {sub && <div style={{fontSize:10, color:"var(--dim)", marginTop:3}}>{sub}</div>}
    </div>
  );
}

function MiniSpark({ data, w = 200, h = 36, color = "var(--accent)" }) {
  if (!data || data.length === 0) return null;
  const min = Math.min(...data), max = Math.max(...data);
  const step = w / (data.length - 1 || 1);
  const pts = data.map((v, i) => {
    const x = i * step;
    const y = h - ((v - min) / (max - min || 1)) * h;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
  return (
    <svg width={w} height={h} style={{display:"block"}}>
      <polyline fill="none" stroke={color} strokeWidth="1.5" points={pts}/>
      <circle cx={(data.length - 1) * step} cy={h - ((data[data.length-1] - min) / (max - min || 1)) * h}
              r="2" fill={color}/>
    </svg>
  );
}

// =========================================================================
// DEAL POPOUT — the showpiece
// =========================================================================
function DealPopout({ id }) {
  const { setAIContext, setAI } = useApp();
  const deal = window.RD.findDeal(id);
  if (!deal) return <div style={{padding:30, color:"var(--dim)"}}>Deal {id} not found.</div>;

  const acct = window.RD.findAccount(deal.accountId);
  const rep  = window.RD.findRep(deal.ownerId);
  const isProblem = deal.riskScore > 70 && !deal.stage.startsWith("Closed");

  // Synthetic stage history → pipeline value over time
  const history = useMemo(() => {
    const days = 90;
    const out = [];
    let v = deal.amount * 0.6;
    for (let i = 0; i < days; i++) {
      v += (Math.random() - 0.45) * deal.amount * 0.04;
      v = Math.max(deal.amount * 0.3, Math.min(deal.amount * 1.2, v));
      out.push(Math.round(v));
    }
    out[out.length - 1] = deal.amount;
    return out;
  }, [id]);

  // Synthetic activity log
  const activities = useMemo(() => buildActivities(deal), [id]);

  // AI commentary state
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAsked, setAiAsked] = useState(false);

  const runAI = async () => {
    setAiBusy(true); setAiAsked(true);
    const prompt = "You are a RevOps analyst inside a Bloomberg-style terminal.\n"
      + "Analyze this single deal in lowercase, terse mono-style, max 5 lines.\n"
      + "Format:\n"
      + "1) read: <one line read of the situation>\n"
      + "2) risks: <comma-separated specific risks>\n"
      + "3) levers: <comma-separated specific actions>\n"
      + "4) p(close): <your estimate %> based on signals\n"
      + "5) recommendation: <one sentence>\n\n"
      + "DEAL:\n" + JSON.stringify({
        account: deal.account, segment: deal.segment, region: deal.region,
        stage: deal.stage, amount: deal.amount, owner: deal.owner,
        forecast: deal.forecast, probability: deal.probability,
        closeDate: deal.closeDate, ageDays: deal.ageDays, stageAge: deal.stageAge,
        lastActivity: deal.lastActivity, multiThread: deal.multiThread,
        competitor: deal.competitor, riskScore: deal.riskScore,
        risks: deal.riskFactors, products: deal.products, nextStep: deal.nextStep
      });
    try {
      const text = await window.claude.complete(prompt);
      setAiText(text);
    } catch (e) {
      setAiText("claude unreachable. heuristic: stage age " + deal.stageAge + "d on " + deal.amount.toLocaleString() + " with risk " + deal.riskScore + ". push for next milestone within 7d or downgrade forecast.");
    }
    setAiBusy(false);
  };

  return (
    <div className="deal-pop">
      {/* ===== Header banner ===== */}
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span style={{fontSize:11, color:"var(--dim)", letterSpacing:".08em"}}>{deal.id}</span>
            <StageTag stage={deal.stage}/>
            <FcstTag f={deal.forecast}/>
            <span className="tag b">{deal.segment}</span>
            <span className="tag b">{deal.region}</span>
          </div>
          <div style={{fontSize:22, fontWeight:800, letterSpacing:"-.01em", fontFamily:"Inter, sans-serif"}}>
            {deal.account}
          </div>
          <div style={{fontSize:11, color:"var(--muted)", marginTop:4}}>{deal.name}</div>
        </div>
        <div style={{display:"flex", alignItems:"center", gap:8}}>
          <span className="btn" onClick={() => alert("Logged.")}>+ ACTIVITY</span>
          <span className="btn primary" onClick={runAI}>ASK CLAUDE</span>
        </div>
      </div>

      {/* ===== Stat strip ===== */}
      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="Amount" value={window.RD.fmtMoney(deal.amount)}
                   sub={"weighted " + window.RD.fmtMoney(Math.round(deal.amount * deal.probability))}/>
        <StatBlock label="Probability" value={Math.round(deal.probability * 100) + "%"}
                   sub={"stage default"} tone={deal.probability > 0.6 ? "up" : ""}/>
        <StatBlock label="Close" value={deal.closeDate}
                   sub={(deal.closeOffset > 0 ? "in " + deal.closeOffset + "d" : Math.abs(deal.closeOffset) + "d ago")}
                   tone={deal.closeOffset > 0 && deal.closeOffset < 14 && !deal.stage.startsWith("Closed") ? "fl" : ""}/>
        <StatBlock label="Stage Age" value={deal.stageAge + "d"}
                   tone={deal.stageAge > 35 ? "dn" : "up"}
                   sub={deal.stageAge > 35 ? "stalled" : "active"}
                   problem={deal.stageAge > 50}/>
        <StatBlock label="Last Activity" value={deal.lastActivity + "d ago"}
                   tone={deal.lastActivity > 14 ? "dn" : "up"}/>
        <StatBlock label="Risk Score" value={deal.riskScore}
                   tone={deal.riskScore > 70 ? "dn" : deal.riskScore > 40 ? "fl" : "up"}
                   problem={deal.riskScore > 70}
                   sub={deal.riskFactors.length + " flags"}/>
        <StatBlock label="Multi-thread" value={deal.multiThread}
                   tone={deal.multiThread < 3 ? "fl" : "up"}
                   sub="contacts"/>
      </div>

      {/* ===== Body grid ===== */}
      <div className="deal-pop-body">
        {/* Left: chart + activity */}
        <div className="deal-pop-l">
          <DealChart history={history} deal={deal}/>
          <DealActivity activities={activities}/>
        </div>

        {/* Right: AI + risks + meta + buttons */}
        <div className="deal-pop-r">
          {window.DealAIScore && <window.DealAIScore deal={deal} acct={acct}/>}
          {window.DealPlaybook && <window.DealPlaybook deal={deal} acct={acct}/>}
          {window.DealValuation && <window.DealValuation deal={deal} acct={acct}/>}

          <div className="deal-card">
            <div className="deal-card-h">CLAUDE READ</div>
            <div className="deal-card-b">
              {!aiAsked && (
                <div style={{color:"var(--dim)", fontSize:11, lineHeight:1.6}}>
                  <p>Ask Claude to read this deal and recommend a play.</p>
                  <p style={{marginTop:8}}>scoped to: amount, stage, age, last activity, risk flags, owner, competitor, products.</p>
                  <span className="btn primary" style={{marginTop:10}} onClick={runAI}>ANALYZE</span>
                </div>
              )}
              {aiBusy && <div className="blink" style={{color:"var(--accent)", fontSize:11}}>thinking…</div>}
              {aiText && (
                <div style={{whiteSpace:"pre-wrap", fontSize:11.5, lineHeight:1.55, color:"var(--text)"}}>
                  {aiText}
                </div>
              )}
              {aiText && (
                <div style={{display:"flex", gap:6, marginTop:10}}>
                  <span className="btn" onClick={runAI}>RE-RUN</span>
                  <span className="btn" onClick={() => {
                    setAIContext({ _label: "deal " + deal.account, deal: { ...deal } });
                    setAI(true);
                  }}>FOLLOW-UP</span>
                </div>
              )}
            </div>
          </div>

          <div className={"deal-card" + (deal.riskFactors.length > 0 ? " risk-card" : "")}>
            <div className="deal-card-h">
              {deal.riskFactors.length > 0 && <span className="problem-dot"></span>}
              RISK FACTORS · <span className="dim">{deal.riskFactors.length}</span>
            </div>
            <div className="deal-card-b">
              {deal.riskFactors.length === 0
                ? <div className="dim" style={{fontSize:11}}>No flags. Trajectory looks clean.</div>
                : deal.riskFactors.map((f, i) => (
                  <div key={i} style={{
                    padding:"6px 8px", borderLeft:"2px solid var(--red)",
                    background:"rgba(255,107,107,.06)",
                    fontSize:11, marginBottom:4
                  }}>{f}</div>
                ))
              }
            </div>
          </div>

          <div className="deal-card">
            <div className="deal-card-h">META</div>
            <div className="deal-card-b" style={{fontSize:11, lineHeight:1.7}}>
              <MetaRow k="Owner" v={<><b>{deal.owner}</b> <span className="dim">· {deal.pod}</span></>}/>
              <MetaRow k="Account" v={<>{deal.account} <span className="dim">· {deal.vertical}</span></>}/>
              <MetaRow k="Created" v={deal.createdAt}/>
              <MetaRow k="Age" v={deal.ageDays + "d"}/>
              <MetaRow k="Source" v={deal.campaign}/>
              <MetaRow k="Competitor" v={deal.competitor || "—"}/>
              <MetaRow k="Products" v={deal.products.join(", ")}/>
              <MetaRow k="Engagement" v={deal.meetings + " mtg · " + deal.emails + " email · " + deal.multiThread + " contacts"}/>
              <MetaRow k="Next Step" v={deal.nextStep}/>
            </div>
          </div>

          {acct && (
            <div className="deal-card">
              <div className="deal-card-h">ACCOUNT</div>
              <div className="deal-card-b" style={{fontSize:11, lineHeight:1.7}}>
                <MetaRow k="ARR" v={window.RD.fmtMoney(acct.arr)}/>
                <MetaRow k="Health" v={<span className={"tag " + (acct.health === "GREEN" ? "n" : acct.health === "YELLOW" ? "w" : "c")}>{acct.health}</span>}/>
                <MetaRow k="Tenure" v={acct.tenure + "y"}/>
                <MetaRow k="Products" v={acct.productCount}/>
                <MetaRow k="Employees" v={acct.employees.toLocaleString()}/>
                <MetaRow k="Last Touch" v={acct.lastTouch + "d ago"}/>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetaRow({ k, v }) {
  return (
    <div style={{display:"grid", gridTemplateColumns:"110px 1fr", gap:8, padding:"3px 0"}}>
      <span className="dim" style={{fontSize:10, textTransform:"uppercase", letterSpacing:".1em"}}>{k}</span>
      <span style={{overflow:"hidden", textOverflow:"ellipsis"}}>{v}</span>
    </div>
  );
}

// ---------- chart ----------
function DealChart({ history, deal }) {
  const w = 760, h = 220, pad = { l:40, r:20, t:20, b:24 };
  const min = Math.min(...history) * 0.95;
  const max = Math.max(...history) * 1.05;
  const step = (w - pad.l - pad.r) / (history.length - 1);
  const yOf = (v) => pad.t + (h - pad.t - pad.b) * (1 - (v - min) / (max - min));
  const pts = history.map((v, i) => (pad.l + i * step) + "," + yOf(v)).join(" ");
  const fillPts = pad.l + "," + (h - pad.b) + " " + pts + " " + (pad.l + (history.length - 1) * step) + "," + (h - pad.b);

  // Stage event markers
  const events = [
    { day: 4,  label: "CREATED" },
    { day: 18, label: "DISCOVERY" },
    { day: 35, label: "SQL" },
    { day: 56, label: "DEMO" },
    { day: 72, label: "PROPOSAL" }
  ].filter(e => e.day < history.length);

  return (
    <div className="deal-card" style={{margin:0, borderRadius:0}}>
      <div className="deal-card-h">
        <span>VALUE TRAJECTORY · 90D</span>
        <span className="dim" style={{fontWeight:500}}>amount × stage prob ($)</span>
      </div>
      <div className="deal-card-b" style={{padding:0}}>
        <svg viewBox={"0 0 " + w + " " + h} style={{width:"100%", height:240, display:"block", background:"var(--bg)"}}>
          {/* grid */}
          {[0,1,2,3,4].map(i => {
            const y = pad.t + (h - pad.t - pad.b) * (i / 4);
            return <line key={i} x1={pad.l} x2={w-pad.r} y1={y} y2={y} stroke="var(--hair)" strokeDasharray="2 4"/>;
          })}
          {/* y axis labels */}
          {[0,1,2,3,4].map(i => {
            const v = max - (max - min) * (i / 4);
            const y = pad.t + (h - pad.t - pad.b) * (i / 4);
            return <text key={i} x={pad.l - 6} y={y + 3} fontSize="9" fill="var(--dim)" textAnchor="end" fontFamily="JetBrains Mono">
              {window.RD.fmtMoneyShort(v)}
            </text>;
          })}
          {/* fill */}
          <polygon points={fillPts} fill="var(--accent)" opacity="0.08"/>
          {/* line */}
          <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.6"/>
          {/* current marker */}
          <circle cx={pad.l + (history.length - 1) * step} cy={yOf(history[history.length-1])}
                  r="3" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2"/>
          {/* event markers */}
          {events.map((e, i) => {
            const x = pad.l + e.day * step;
            return (
              <g key={i}>
                <line x1={x} x2={x} y1={pad.t} y2={h - pad.b}
                      stroke="var(--blue)" strokeDasharray="2 3" opacity="0.5"/>
                <text x={x + 3} y={pad.t + 10} fontSize="8" fill="var(--blue)"
                      fontFamily="JetBrains Mono" letterSpacing=".08em">{e.label}</text>
              </g>
            );
          })}
          {/* close-date target */}
          <line x1={w - pad.r} x2={w - pad.r} y1={pad.t} y2={h - pad.b}
                stroke="var(--green)" strokeWidth="1"/>
          <text x={w - pad.r - 3} y={pad.t + 10} fontSize="8" fill="var(--green)"
                fontFamily="JetBrains Mono" textAnchor="end">CLOSE→</text>
        </svg>
      </div>
    </div>
  );
}

// ---------- activity log ----------
function buildActivities(deal) {
  const acts = [];
  const now = 0;
  const rand = (n) => Math.floor(Math.random() * n);
  const ICONS = {
    EMAIL: { tag: "EMAIL", c: "b" }, MEETING: { tag: "MTG", c: "b" },
    NOTE: { tag: "NOTE", c: "fl" }, STAGE: { tag: "STAGE↑", c: "n" },
    SLIP: { tag: "SLIP↓", c: "c" }, PROPOSAL: { tag: "PROP", c: "amber" },
    CALL: { tag: "CALL", c: "b" }, RISK: { tag: "RISK", c: "c" }
  };
  // generic timeline
  acts.push({ t: 0, type:"NOTE", who: deal.owner, text: deal.nextStep + " — open" });
  if (deal.lastActivity > 0) acts.push({ t: -deal.lastActivity, type:"EMAIL", who: deal.owner, text: "Sent: pricing follow-up + ROI deck" });
  if (deal.stageAge < 30) acts.push({ t: -deal.stageAge, type:"STAGE", who: deal.owner, text: "Advanced to " + deal.stage });
  acts.push({ t: -deal.stageAge - 4, type:"MEETING", who: deal.owner, text: "Champion sync · 30m · 4 attendees" });
  acts.push({ t: -deal.stageAge - 12, type:"CALL", who: deal.owner, text: "Discovery — pain mapped, budget identified" });
  if (deal.riskFactors.length > 0) acts.push({ t: -deal.stageAge - 6, type:"RISK", who: "system", text: "Auto-flagged: " + deal.riskFactors[0] });
  if (deal.competitor) acts.push({ t: -deal.stageAge - 9, type:"NOTE", who: deal.owner, text: "Competitor in: " + deal.competitor });
  acts.push({ t: -deal.ageDays + 5, type:"PROPOSAL", who: deal.owner, text: "Proposal sent v1 — " + window.RD.fmtMoney(deal.amount) });
  acts.push({ t: -deal.ageDays + 2, type:"STAGE", who: deal.owner, text: "Created · source: " + deal.campaign });
  return acts.sort((a, b) => b.t - a.t).map(a => ({ ...a, icon: ICONS[a.type] || ICONS.NOTE }));
}

function DealActivity({ activities }) {
  return (
    <div className="deal-card" style={{margin:0, marginTop:0, borderTop:"1px solid var(--hair-2)"}}>
      <div className="deal-card-h">
        <span>ACTIVITY · {activities.length}</span>
        <span className="dim" style={{fontWeight:500}}>chronological · newest first</span>
      </div>
      <div className="deal-card-b" style={{padding:0}}>
        {activities.map((a, i) => (
          <div key={i} style={{
            display:"grid",
            gridTemplateColumns:"60px 70px 90px 1fr",
            gap:10, padding:"7px 14px",
            borderBottom:"1px solid var(--hair)",
            fontSize:11, alignItems:"center"
          }}>
            <span className={"tag " + (a.icon.c === "amber" ? "" : a.icon.c)}
                  style={{
                    color: a.icon.c === "amber" ? "var(--accent)" : undefined,
                    borderColor: a.icon.c === "amber" ? "var(--accent)" : undefined
                  }}>{a.icon.tag}</span>
            <span className="dim mono-num" style={{fontSize:10}}>
              {a.t === 0 ? "now" : a.t + "d"}
            </span>
            <span className="muted" style={{fontSize:10}}>{a.who}</span>
            <span>{a.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// =========================================================================
// ACCOUNT POPOUT
// =========================================================================
function AccountPopout({ id }) {
  const acct = window.RD.findAccount(id);
  if (!acct) return <div style={{padding:30}}>Account not found.</div>;
  const deals = window.RD.dealsForAccount(id);
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const won = deals.filter(d => d.stage === "Closed Won");
  const totalOpen = open.reduce((s, d) => s + d.amount, 0);
  const wonAmt = won.reduce((s, d) => s + d.amount, 0);
  const renewal = window.RD.RENEWALS.find(r => r.accountId === id);
  const isProblem = acct.health === "RED";

  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{acct.id}</span>
            <span className="tag b">{acct.segment}</span>
            <span className="tag b">{acct.region}</span>
            <span className="tag b">{acct.vertical}</span>
            <span className={"tag " + (acct.health === "GREEN" ? "n" : acct.health === "YELLOW" ? "w" : "c")}>{acct.health}</span>
          </div>
          <div style={{fontSize:24, fontWeight:800, fontFamily:"Inter, sans-serif", letterSpacing:"-.01em"}}>{acct.name}</div>
          <div className="muted" style={{marginTop:4, fontSize:11}}>{acct.employees.toLocaleString()} employees · {acct.tenure}y tenure · {acct.productCount} products</div>
        </div>
      </div>

      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="ARR" value={window.RD.fmtMoney(acct.arr)} tone="up"/>
        <StatBlock label="Open Pipe" value={window.RD.fmtMoneyShort(totalOpen)} sub={open.length + " deals"}/>
        <StatBlock label="Lifetime Won" value={window.RD.fmtMoneyShort(wonAmt)} sub={won.length + " deals"}/>
        <StatBlock label="Last Touch" value={acct.lastTouch + "d"} tone={acct.lastTouch > 21 ? "dn" : "up"}/>
        {renewal && <StatBlock label="Renewal" value={renewal.renewalDate}
          tone={renewal.churnSig > 60 ? "dn" : "up"}
          problem={renewal.churnSig > 65}
          sub={"churn-sig " + renewal.churnSig}/>}
      </div>

      <div className="deal-pop-body" style={{gridTemplateColumns:"1fr 320px"}}>
        <div className="deal-pop-l">
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">DEALS · {deals.length}</div>
            <div className="deal-card-b" style={{padding:0}}>
              <table>
                <thead><tr>
                  <th>ID</th><th>Name</th><th>Stage</th><th>FCST</th>
                  <th style={{textAlign:"right"}}>Amount</th><th>Close</th><th>Owner</th>
                </tr></thead>
                <tbody>
                  {deals.map(d => (
                    <tr key={d.id}>
                      <td className="dim mono-num" style={{fontSize:10}}>{d.id}</td>
                      <td>{d.name}</td>
                      <td><StageTag stage={d.stage}/></td>
                      <td><FcstTag f={d.forecast}/></td>
                      <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                      <td className="dim mono-num">{d.closeDate}</td>
                      <td className="muted" style={{fontSize:10}}>{d.owner}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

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
                <MetaRow k="Usage" v={<span className={renewal.usageDelta < 0 ? "dn" : "up"}>{renewal.usageDelta > 0 ? "+" : ""}{Math.round(renewal.usageDelta * 100)}%</span>}/>
                <MetaRow k="NPS Trend" v={renewal.npsTrend}/>
                <MetaRow k="Tickets QTD" v={renewal.supportTickets}/>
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
            <div className="deal-card-h">CONTACTS</div>
            <div className="deal-card-b" style={{fontSize:11}}>
              <ContactRow name="Sarah Choi" role="VP Ops" status="champion"/>
              <ContactRow name="Mark Linder" role="CFO" status="economic"/>
              <ContactRow name="Diego Pares" role="IT Director" status="user"/>
              <ContactRow name="Anita Vohra" role="GM" status="exec"/>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ContactRow({ name, role, status }) {
  const c = status === "champion" ? "n" : status === "economic" ? "amber" : status === "exec" ? "b" : "fl";
  return (
    <div style={{display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:"1px solid var(--hair)"}}>
      <span><b>{name}</b> <span className="dim">{role}</span></span>
      <span className={"tag " + c} style={c==="amber"?{color:"var(--accent)",borderColor:"var(--accent)"}:undefined}>{status}</span>
    </div>
  );
}

// =========================================================================
// REP POPOUT
// =========================================================================
function RepPopout({ id }) {
  const rep = window.RD.findRep(id);
  if (!rep) return <div style={{padding:30}}>Rep not found.</div>;
  const deals = window.RD.dealsForRep(id);
  const openAmt = deals.filter(d => !d.stage.startsWith("Closed")).reduce((s, d) => s + d.amount, 0);
  const wonAmt = deals.filter(d => d.stage === "Closed Won").reduce((s, d) => s + d.amount, 0);
  const isProblem = rep.ramped && rep.attainmentQ < 0.55;

  // synthetic 13-week activity sparkline
  const spark = useMemo(() => Array.from({length:13}, (_, i) => Math.round((rep.activitiesWk * 0.6) + Math.random() * rep.activitiesWk * 0.6)), [id]);

  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{rep.id} · @{rep.handle}</span>
            <span className="tag b">{rep.pod}</span>
            <span className="tag b">{rep.segment}</span>
            <span className="tag b">{rep.region}</span>
            {rep.ramped ? <span className="tag n">RAMPED</span> : <span className="tag w">RAMPING</span>}
          </div>
          <div style={{fontSize:24, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{rep.name}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>{rep.tenure}y tenure</div>
        </div>
      </div>

      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="Quota Q" value={window.RD.fmtMoneyShort(rep.quotaQ)}/>
        <StatBlock label="Closed Q" value={window.RD.fmtMoneyShort(rep.closedQ)} tone="up"/>
        <StatBlock label="Attainment" value={Math.round(rep.attainmentQ * 100) + "%"}
                   tone={rep.attainmentQ >= 1 ? "up" : rep.attainmentQ >= 0.55 ? "fl" : "dn"}
                   problem={isProblem}/>
        <StatBlock label="Pipe Cov" value={rep.pipelineCoverage + "×"}
                   tone={rep.pipelineCoverage > 3 ? "up" : "fl"}/>
        <StatBlock label="Win Rate" value={Math.round(rep.winRate * 100) + "%"}/>
        <StatBlock label="Cycle" value={rep.cycleAvg + "d"}/>
        <StatBlock label="Last Won" value={rep.lastWonDays + "d ago"}
                   tone={rep.lastWonDays > 30 ? "dn" : "up"}/>
      </div>

      <div className="deal-pop-body" style={{gridTemplateColumns:"1fr 320px"}}>
        <div className="deal-pop-l">
          <div className="deal-card" style={{margin:0}}>
            <div className="deal-card-h">
              <span>ACTIVITY · 13W</span>
              <span className="dim">avg {Math.round(spark.reduce((a,b)=>a+b,0)/spark.length)}/wk</span>
            </div>
            <div className="deal-card-b" style={{padding:14}}>
              <MiniSpark data={spark} w={760} h={80} color="var(--accent)"/>
            </div>
          </div>
          <div className="deal-card" style={{margin:0, borderTop:"1px solid var(--hair-2)"}}>
            <div className="deal-card-h">DEALS · {deals.length}</div>
            <div className="deal-card-b" style={{padding:0, maxHeight:380, overflow:"auto"}}>
              <table>
                <thead><tr>
                  <th>Account</th><th>Stage</th><th>FCST</th>
                  <th style={{textAlign:"right"}}>Amount</th><th>Close</th><th>R</th>
                </tr></thead>
                <tbody>
                  {deals.map(d => (
                    <tr key={d.id}>
                      <td>{d.account}</td>
                      <td><StageTag stage={d.stage}/></td>
                      <td><FcstTag f={d.forecast}/></td>
                      <td className="num">{window.RD.fmtMoney(d.amount)}</td>
                      <td className="dim mono-num">{d.closeDate}</td>
                      <td className="num"><RiskCell score={d.riskScore}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="deal-pop-r">
          <div className="deal-card">
            <div className="deal-card-h">PIPELINE</div>
            <div className="deal-card-b" style={{fontSize:11, lineHeight:1.8}}>
              <MetaRow k="Open Amount" v={window.RD.fmtMoney(openAmt)}/>
              <MetaRow k="Won YTD" v={window.RD.fmtMoney(wonAmt)}/>
              <MetaRow k="Open Deals" v={deals.filter(d => !d.stage.startsWith("Closed")).length}/>
              <MetaRow k="Avg Deal" v={window.RD.fmtMoney(Math.round(openAmt / Math.max(1, deals.filter(d => !d.stage.startsWith("Closed")).length)))}/>
            </div>
          </div>
          <div className="deal-card">
            <div className="deal-card-h">CADENCE</div>
            <div className="deal-card-b" style={{fontSize:11, lineHeight:1.8}}>
              <MetaRow k="Activities/wk" v={rep.activitiesWk}/>
              <MetaRow k="Meetings/wk" v={rep.meetingsWk}/>
            </div>
          </div>
          {isProblem && (
            <div className="deal-card risk-card">
              <div className="deal-card-h">
                <span className="problem-dot"></span>COACHING FLAG
              </div>
              <div className="deal-card-b" style={{fontSize:11, lineHeight:1.55}}>
                Below 55% attainment as ramped rep. Pipe cov {rep.pipelineCoverage}×, last win {rep.lastWonDays}d ago.<br/>
                Recommended: deal review weekly, pair on Top-3 opps.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// RENEWAL POPOUT (light — references account)
// =========================================================================
function RenewalPopout({ id }) {
  const r = window.RD.findRenewal(id);
  if (!r) return <div style={{padding:30}}>Renewal not found.</div>;
  return <AccountPopout id={r.accountId}/>;
}

// =========================================================================
// CAMPAIGN POPOUT
// =========================================================================
function CampaignPopout({ id }) {
  const c = window.RD.findCampaign(id);
  if (!c) return <div style={{padding:30}}>Campaign not found.</div>;
  const isProblem = c.pipelineRatio < 3 && c.status === "Active";
  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:11}}>{c.id}</span>
            <span className="tag b">{c.type}</span>
            <span className={"tag " + (c.status === "Active" ? "n" : c.status === "Paused" ? "w" : "c")}>{c.status}</span>
          </div>
          <div style={{fontSize:22, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{c.name}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>Owner {c.ownerName} · running {c.ageDays}d</div>
        </div>
      </div>
      <div style={{display:"flex", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)"}}>
        <StatBlock label="Spend" value={window.RD.fmtMoneyShort(c.spend)}/>
        <StatBlock label="Pipeline" value={window.RD.fmtMoneyShort(c.oppsAmt)} tone="up"/>
        <StatBlock label="Won" value={window.RD.fmtMoneyShort(c.wonAmt)} tone="up"/>
        <StatBlock label="Pipe Ratio" value={c.pipelineRatio + "×"} tone={c.pipelineRatio >= 5 ? "up" : c.pipelineRatio >= 3 ? "fl" : "dn"} problem={isProblem}/>
        <StatBlock label="CAC" value={window.RD.fmtMoney(c.cac)}/>
        <StatBlock label="MQLs" value={c.mqls.toLocaleString()}/>
        <StatBlock label="SQLs" value={c.sqls.toLocaleString()}/>
      </div>
      <div style={{padding:"30px 40px", color:"var(--muted)", fontSize:11.5, lineHeight:1.6}}>
        <p>Funnel: <b className="mono-num">{c.leads}</b> leads → <b className="mono-num">{c.mqls}</b> MQL → <b className="mono-num">{c.sqls}</b> SQL → <b className="mono-num up">{window.RD.fmtMoneyShort(c.wonAmt)}</b> won</p>
      </div>
    </div>
  );
}

// =========================================================================
// PROBLEM POPOUT — filtered drill-in for a problem zone
// =========================================================================
const PROBLEM_KINDS = {
  stalled: {
    title: "STALLED DEALS",
    sub: "risk score > 70 · open",
    columns: ["Account", "Stage", "Owner", "Stale", "Amount", "Risk"],
    rows: () => window.RD.DEALS
      .filter(d => d.riskScore > 70 && !d.stage.startsWith("Closed"))
      .sort((a,b) => b.riskScore - a.riskScore),
    render: (d) => [
      d.account,
      <StageTag key="s" stage={d.stage}/>,
      d.owner,
      <span key="ds" className="mono-num dn">{d.lastActivity}d</span>,
      <span key="a" className="mono-num">{window.RD.fmtMoney(d.amount)}</span>,
      <RiskCell key="r" score={d.riskScore}/>,
    ],
    rowKey: (d) => d.id,
    open: (d, openPopout) => openPopout({ kind: "deal", id: d.id }),
    totalLabel: "Total $ stalled",
    totalValue: (rows) => window.RD.fmtMoneyShort(rows.reduce((s,d)=>s+d.amount, 0)),
  },
  slipped: {
    title: "SLIPPED FROM PRIOR Q",
    sub: "open · slipped from previous quarter",
    columns: ["Account", "Stage", "Owner", "Close", "Amount", "Risk"],
    rows: () => window.RD.DEALS.filter(d => d.slippedQ && !d.stage.startsWith("Closed"))
      .sort((a,b) => b.amount - a.amount),
    render: (d) => [
      d.account,
      <StageTag key="s" stage={d.stage}/>,
      d.owner,
      <span key="oc" className="dim mono-num">{d.closeDate}</span>,
      <span key="a" className="mono-num">{window.RD.fmtMoney(d.amount)}</span>,
      <RiskCell key="r" score={d.riskScore}/>,
    ],
    rowKey: (d) => d.id,
    open: (d, openPopout) => openPopout({ kind: "deal", id: d.id }),
    totalLabel: "Total $ slipped",
    totalValue: (rows) => window.RD.fmtMoneyShort(rows.reduce((s,d)=>s+d.amount, 0)),
  },
  churnRisk: {
    title: "CHURN-RISK RENEWALS",
    sub: "churn-sig > 65 · open",
    columns: ["Account", "CSM", "Renewal", "ARR", "Churn Sig"],
    rows: () => window.RD.RENEWALS.filter(r => r.churnSig > 65 && r.status !== "Closed")
      .sort((a,b) => b.churnSig - a.churnSig),
    render: (r) => [
      r.account,
      r.csm,
      <span key="d" className="mono-num">{r.renewalDate}</span>,
      <span key="a" className="mono-num">{window.RD.fmtMoney(r.arr)}</span>,
      <span key="cs" className="mono-num dn"><span className="problem-dot"></span>{r.churnSig}</span>,
    ],
    rowKey: (r) => r.id,
    open: (r, openPopout) => openPopout({ kind: "renewal", id: r.id }),
    totalLabel: "ARR at risk",
    totalValue: (rows) => window.RD.fmtMoneyShort(rows.reduce((s,r)=>s+r.arr, 0)),
  },
  coldReps: {
    title: "COLD REPS",
    sub: "ramped · attainment below 55%",
    columns: ["Rep", "Pod", "Tenure", "Attainment", "Coverage", "Last Won"],
    rows: () => window.RD.REPS.filter(r => r.ramped && r.attainmentQ < 0.55)
      .sort((a,b) => a.attainmentQ - b.attainmentQ),
    render: (r) => [
      r.name,
      r.pod,
      r.tenure + "y",
      <span key="a" className="mono-num dn"><span className="problem-dot"></span>{Math.round(r.attainmentQ*100)}%</span>,
      <span key="p" className="mono-num">{r.pipelineCoverage}×</span>,
      <span key="l" className="dim mono-num">{r.lastWonDays}d</span>,
    ],
    rowKey: (r) => r.id,
    open: (r, openPopout) => openPopout({ kind: "rep", id: r.id }),
    totalLabel: "Reps below floor",
    totalValue: (rows) => rows.length + " of " + window.RD.REPS.filter(r=>r.ramped).length,
  },
  lowROICampaigns: {
    title: "LOW-ROI CAMPAIGNS",
    sub: "active, pipe ratio < 3×",
    columns: ["Campaign", "Type", "Spend", "Pipeline", "Won", "Pipe Ratio"],
    rows: () => window.RD.CAMPAIGNS.filter(c => c.status === "Active" && c.pipelineRatio < 3)
      .sort((a,b) => a.pipelineRatio - b.pipelineRatio),
    render: (c) => [
      c.name,
      <span key="t" className="dim">{c.type}</span>,
      <span key="s" className="mono-num">{window.RD.fmtMoneyShort(c.spend)}</span>,
      <span key="p" className="mono-num">{window.RD.fmtMoneyShort(c.oppsAmt)}</span>,
      <span key="w" className="mono-num up">{window.RD.fmtMoneyShort(c.wonAmt)}</span>,
      <span key="r" className="mono-num dn"><span className="problem-dot"></span>{c.pipelineRatio}×</span>,
    ],
    rowKey: (c) => c.id,
    open: (c, openPopout) => openPopout({ kind: "campaign", id: c.id }),
    totalLabel: "Wasted spend",
    totalValue: (rows) => window.RD.fmtMoneyShort(rows.reduce((s,c)=>s+c.spend, 0)),
  },
};

function ProblemPopout({ zone }) {
  const { openPopout } = useApp();
  const def = PROBLEM_KINDS[zone];
  if (!def) return <div style={{padding:30}}>Unknown problem zone "{zone}"</div>;
  const rows = def.rows();
  return (
    <div className="deal-pop">
      <div className="deal-pop-banner problem">
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            <span className="problem-dot"></span>
            <span className="dim" style={{fontSize:11}}>PROBLEM ZONE</span>
            <span className="tag c">{rows.length} HITS</span>
          </div>
          <div style={{fontSize:22, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{def.title}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>{def.sub}</div>
        </div>
        <div style={{textAlign:"right"}}>
          <div className="dim" style={{fontSize:10, letterSpacing:".1em"}}>{def.totalLabel.toUpperCase()}</div>
          <div className="mono-num dn" style={{fontSize:24, fontWeight:800}}>{def.totalValue(rows)}</div>
        </div>
      </div>
      <div style={{flex:1, minHeight:0, overflow:"auto"}}>
        <table className="dpop-table" style={{width:"100%", borderCollapse:"collapse"}}>
          <thead>
            <tr>
              {def.columns.map((c,i) => (
                <th key={c} style={{
                  textAlign: i === 0 ? "left" : i >= def.columns.length - 2 ? "right" : "left",
                  padding:"10px 14px",
                  fontSize:9, letterSpacing:".14em", color:"var(--dim)",
                  borderBottom:"1px solid var(--hair-2)",
                  position:"sticky", top:0, background:"var(--panel)", zIndex:1,
                }}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const cells = def.render(r);
              return (
                <tr key={def.rowKey(r)}
                    onClick={() => def.open(r, openPopout)}
                    style={{cursor:"pointer", borderBottom:"1px solid var(--hair)"}}
                    className="problem-row">
                  {cells.map((c, i) => (
                    <td key={i} style={{
                      padding:"9px 14px",
                      textAlign: i === 0 ? "left" : i >= cells.length - 2 ? "right" : "left",
                      fontSize:11.5,
                      fontWeight: i === 0 ? 600 : 400,
                    }}>{c}</td>
                  ))}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={def.columns.length} style={{padding:40, textAlign:"center", color:"var(--dim)"}}>No hits — clean book.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =========================================================================
// dispatcher
// =========================================================================
function PopoutContent() {
  const { popout } = useApp();
  if (!popout) return null;
  if (popout.kind === "deal")     return <DealPopout id={popout.id}/>;
  if (popout.kind === "account")  return React.createElement(window.AccountPopout, { id: popout.id });
  if (popout.kind === "rep")      return React.createElement(window.RepPopout, { id: popout.id });
  if (popout.kind === "renewal")  return <RenewalPopout id={popout.id}/>;
  if (popout.kind === "campaign") return React.createElement(window.CampaignPopout, { id: popout.id });
  if (popout.kind === "problem")  return <ProblemPopout zone={popout.zone}/>;
  if (popout.kind === "drill")    return <window.DrillPopout spec={popout.spec} drill={popout.preset}/>;
  return null;
}

Object.assign(window, { DealPopout, AccountPopout, RepPopout, RenewalPopout, CampaignPopout, ProblemPopout, PopoutContent, MiniSpark, StatBlock, MetaRow });
