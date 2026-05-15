/* =========================================================================
   WAR ROOM — Cinematic auto-rotating deal cards for QBR / forecast calls
   - Picks top 8 high-stakes deals by composite (risk + amount + stage age)
   - Auto-advances every N seconds (configurable)
   - Space pauses, ←/→ navigate, Esc exits to dash
   ========================================================================= */

const { useState: useStateW, useEffect: useEffectW, useMemo: useMemoW, useRef: useRefW } = React;

function WarRoomPage() {
  const { setRoute, openPopout, setAIContext, setAI, tweaks } = useApp();

  // Pick the 8 most "war room worthy" deals — open, high amount × risk
  const deals = useMemoW(() => {
    const open = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed"));
    return [...open]
      .map(d => ({ d, score: (d.riskScore + 30) * Math.log10(d.amount + 1) + d.stageAge * 5 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map(x => x.d);
  }, []);

  const [idx, setIdx] = useStateW(0);
  const [paused, setPaused] = useStateW(false);
  const [progress, setProgress] = useStateW(0); // 0..1 to next slide
  const ROTATE_MS = 14000;

  // Auto-advance ticker
  useEffectW(() => {
    if (paused || tweaks.featWarRoomAutoplay === false) return;
    setProgress(0);
    const start = Date.now();
    const t = setInterval(() => {
      const elapsed = Date.now() - start;
      const p = elapsed / ROTATE_MS;
      if (p >= 1) {
        setIdx(i => (i + 1) % deals.length);
      } else {
        setProgress(p);
      }
    }, 80);
    return () => clearInterval(t);
  }, [paused, idx, deals.length]);

  // Hotkeys
  useEffectW(() => {
    const h = (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === " ") { e.preventDefault(); setPaused(p => !p); }
      else if (e.key === "ArrowRight") { setIdx(i => (i + 1) % deals.length); setProgress(0); }
      else if (e.key === "ArrowLeft")  { setIdx(i => (i - 1 + deals.length) % deals.length); setProgress(0); }
      else if (e.key === "Escape") { setRoute("dash"); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [deals.length, setRoute]);

  if (!deals.length) return <div style={{padding:60, textAlign:"center"}}>No deals.</div>;
  const deal = deals[idx];

  return (
    <div className="warroom" data-hub-focus="top-deal">
      {/* Top control bar */}
      <div className="wr-topbar">
        <div className="wr-progress"><div className="wr-progress-fill" style={{width: progress*100 + "%"}}></div></div>
        <div className="wr-dots">
          {deals.map((d, i) => (
            <span key={d.id} className={"wr-dot" + (i === idx ? " on" : "")}
                  onClick={() => { setIdx(i); setProgress(0); }} title={d.account}></span>
          ))}
        </div>
        <div className="wr-controls">
          <span className="wr-label">WAR ROOM</span>
          <span className="wr-pos">{String(idx+1).padStart(2,"0")} / {String(deals.length).padStart(2,"0")}</span>
          <span className="btn" onClick={() => { setIdx(i => (i - 1 + deals.length) % deals.length); setProgress(0); }}>←</span>
          <span className="btn" onClick={() => setPaused(p => !p)} style={{minWidth:60}}>
            {paused ? "▶ PLAY" : "⏸ PAUSE"}
          </span>
          <span className="btn" onClick={() => { setIdx(i => (i + 1) % deals.length); setProgress(0); }}>→</span>
          <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 4px"}}></span>
          <span className="btn" onClick={() => setRoute("dash")}>ESC · EXIT</span>
        </div>
      </div>

      {/* Big card */}
      <WarRoomCard key={deal.id} deal={deal}
                   openPopout={openPopout}
                   askClaude={() => {
                     setAIContext({ _label: "WAR ROOM · " + deal.account,
                       deal: {
                         account: deal.account, stage: deal.stage, amount: deal.amount,
                         owner: deal.owner, closeDate: deal.closeDate, risk: deal.riskScore,
                         flags: deal.riskFactors, competitor: deal.competitor, nextStep: deal.nextStep
                       }});
                     setAI(true);
                   }}/>
    </div>
  );
}

// ---- one rotating card ---------------------------------------------------
function WarRoomCard({ deal, openPopout, askClaude }) {
  const stages = ["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won"];
  const stageIdx = stages.indexOf(deal.stage);

  // synthetic stakeholders
  const stakeholders = useMemoW(() => {
    const N = Math.max(3, Math.min(6, deal.multiThread + 1));
    const roles = ["Economic Buyer","Champion","User Lead","Procurement","Legal","Security","Exec Sponsor"];
    const sentiments = ["positive","neutral","negative","positive","positive","neutral"];
    const firsts = ["Sasha","Jordan","Priya","Marco","Lin","Devon","Naomi","Theo"];
    const lasts = ["Webb","Park","Rao","Diaz","Chen","Ortiz","Olsen","Patel"];
    const out = [];
    let seed = deal.id.charCodeAt(deal.id.length-1) + deal.amount/1000;
    const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < N; i++) {
      out.push({
        name: firsts[Math.floor(r()*firsts.length)] + " " + lasts[Math.floor(r()*lasts.length)],
        role: roles[i % roles.length],
        sentiment: r() > .55 ? "positive" : r() > .35 ? "neutral" : "negative",
        lastTouch: Math.floor(r()*30)
      });
    }
    return out;
  }, [deal.id]);

  // PERSONA GAP ANALYSIS
  const personaAnalysis = useMemoW(() => {
    const required = [
      { role: "Economic Buyer", critical: true,  why:"Signs the check — without them you don't have a deal" },
      { role: "Champion",       critical: true,  why:"Internal advocate driving the buying process" },
      { role: "Exec Sponsor",   critical: deal.amount >= 500000, why:"Required for whale deals — exec air cover" },
      { role: "User Lead",      critical: false, why:"Validates product fit and adoption pathway" },
      { role: "Procurement",    critical: deal.amount >= 250000, why:"Owns contract paper, can stall for weeks if engaged late" },
      { role: "Legal",          critical: deal.stage === "Negotiation" || deal.stage === "Verbal", why:"MSA/redline cycle — must engage before Verbal" },
      { role: "Security",       critical: false, why:"Common in ENT — InfoSec review is a common blocker" }
    ];
    const covered = new Set(stakeholders.map(s => s.role));
    const gaps = required.filter(p => !covered.has(p.role));
    const criticalGaps = gaps.filter(p => p.critical);
    return { required, covered, gaps, criticalGaps };
  }, [deal.id, stakeholders, deal.amount, deal.stage]);

  // TOPIC COACHING HIGHLIGHTS — surface CRO-level patterns
  const topicCoaching = useMemoW(() => {
    const out = [];
    if (personaAnalysis.criticalGaps.length > 0) {
      out.push({
        topic: "STAKEHOLDER MAP",
        tone: "dn",
        action: "ENGAGE " + personaAnalysis.criticalGaps[0].role.toUpperCase(),
        body: "Missing " + personaAnalysis.criticalGaps.map(g => g.role).join(" + ") + " — " + personaAnalysis.criticalGaps[0].why,
        who: "rep + " + (deal.amount >= 500000 ? "CRO" : "manager"),
        why: "Single-threaded deals close 38% less. Critical persona gaps are the #1 predictor of slip."
      });
    }
    if (deal.stage === "Verbal" && deal.lastActivity > 7) {
      out.push({
        topic: "CONTRACT VELOCITY",
        tone: "dn",
        action: "FORCE LEGAL ENGAGEMENT",
        body: "Verbal received but silent " + deal.lastActivity + "d. Legal not engaged → no paper → slip risk every day.",
        who: "rep + legal team",
        why: "Median Verbal→Won is 15d. Past 21d, conversion drops to 60%."
      });
    }
    if (deal.competitor) {
      out.push({
        topic: "COMPETITIVE PLAY",
        tone: "fl",
        action: "RUN BATTLECARD vs " + deal.competitor.toUpperCase(),
        body: deal.competitor + " is in late. Most common loss reason vs them: " + (deal.competitor === "Salesforce" ? "platform breadth perception" : deal.competitor === "HubSpot" ? "price + simplicity" : "incumbent inertia") + ".",
        who: "rep + product marketing",
        why: "Late-stage competitive losses can flip with the right SE + customer reference."
      });
    }
    if (deal.stageAge > 40) {
      out.push({
        topic: "STAGE VELOCITY",
        tone: "fl",
        action: "BREAK THE LOG-JAM",
        body: "Sitting in " + deal.stage + " " + deal.stageAge + "d (median: 28d). Run a mutual close plan session this week.",
        who: "rep + manager",
        why: "Every additional week in stage past median = ~3% close probability decay."
      });
    }
    if (deal.riskScore > 80) {
      out.push({
        topic: "DEAL HEALTH",
        tone: "dn",
        action: "EXEC ESCALATE TODAY",
        body: "Risk " + deal.riskScore + " · " + (deal.riskFactors[0] || "multiple signals") + ". Get CRO involved before EOW or downgrade out of Commit.",
        who: "rep + CRO",
        why: "Risk >80 deals have 22% close rate. Either intervene now or right-size the forecast."
      });
    }
    if (out.length === 0) {
      out.push({
        topic: "EXECUTION",
        tone: "up",
        action: "PROTECT THE CLOSE PATH",
        body: "All signals in band. Lock the next milestone, confirm legal is engaged, and protect calendar.",
        who: "rep",
        why: "Winnable inside quarter. Focus is execution, not pipeline."
      });
    }
    return out;
  }, [deal.id, personaAnalysis, deal.lastActivity, deal.competitor, deal.stageAge, deal.riskScore]);

  // synthetic 14-day activity heatmap
  const activity = useMemoW(() => {
    let seed = deal.id.charCodeAt(deal.id.length-1) * 17 + deal.amount/100;
    const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    return Array.from({length: 21}, (_, i) => Math.floor(r() * (i > 14 ? 6 : i > 7 ? 3 : 2)));
  }, [deal.id]);

  // similar deal benchmark
  const peers = useMemoW(() => {
    const won = window.RD.DEALS.filter(d => d.stage === "Closed Won" && d.segment === deal.segment);
    if (!won.length) return null;
    const avgDays = Math.round(won.reduce((s,d)=>s+d.ageDays, 0)/won.length);
    const avgAmt = won.reduce((s,d)=>s+d.amount, 0)/won.length;
    return { avgDays, avgAmt, count: won.length };
  }, [deal.id]);

  // ai play (heuristic)
  const play = useMemoW(() => {
    if (deal.riskScore > 80) return { tone: "dn", title: "EXECUTIVE ESCALATE TODAY", body: "Risk score " + deal.riskScore + " with " + (deal.riskFactors[0]||"signal silence") + ". Get CRO on a call with their EB before EOW or downgrade out of Commit." };
    if (deal.stageAge > 40) return { tone: "fl", title: "BREAK THE LOG-JAM", body: "Sitting in " + deal.stage + " for " + deal.stageAge + "d. Run a mutual close plan session this week — every additional day reduces close probability ~3%." };
    if (deal.competitor) return { tone: "fl", title: "COMPETITIVE FLANK", body: deal.competitor + " is in late. Pull battlecard #" + (deal.competitor.length*7%9+1) + " and book a head-to-head demo with the EB this sprint." };
    if (deal.multiThread < 3) return { tone: "fl", title: "THREAD WIDER", body: "Only " + deal.multiThread + " contacts in play. Map 2 more personas (Legal, Finance) before next milestone — single-threaded deals close 38% less often." };
    return { tone: "up", title: "PRESSURE THE CLOSE", body: "Multi-threaded, on time, " + Math.round(deal.probability*100) + "% prob. Lock the verbal and route to legal — this is winnable inside the quarter." };
  }, [deal.id]);

  return (
    <div className="wr-card">
      {/* Header — huge title */}
      <div className="wr-card-head">
        <div className="wr-card-head-l">
          <div className="wr-eyebrow">
            <span className="amber">{deal.id}</span> · {deal.segment} · {deal.region} · {deal.vertical}
            {deal.slippedQ && <span className="tag w" style={{marginLeft:8}}>↪ SLIPPED Q</span>}
          </div>
          <div className="wr-title">{deal.account}</div>
          <div className="wr-sub">
            <span className="wr-amount">{window.RD.fmtMoney(deal.amount)}</span>
            <span className="wr-pipe">·</span>
            <StageTag stage={deal.stage}/>
            <span className="wr-pipe">·</span>
            <span>close <b>{deal.closeDate}</b></span>
            <span className="wr-pipe">·</span>
            <span>{deal.owner}</span>
          </div>
        </div>
        <div className="wr-card-head-r">
          <div className="wr-riskbig">
            <div className="wr-risk-l">RISK</div>
            <div className={"wr-risk-v " + (deal.riskScore > 70 ? "dn" : deal.riskScore > 40 ? "fl" : "up")}>{deal.riskScore}</div>
            <div className="wr-risk-l">{deal.stageAge}d in stage</div>
          </div>
        </div>
      </div>

      {/* Stage rail */}
      <div className="wr-rail">
        {stages.map((s, i) => (
          <div key={s} className={"wr-rail-step" + (i < stageIdx ? " past" : i === stageIdx ? " curr" : "")}>
            <div className="wr-rail-dot"></div>
            <div className="wr-rail-l">{s}</div>
            {i === stageIdx && <div className="wr-rail-now">▼ NOW · {deal.stageAge}d</div>}
          </div>
        ))}
      </div>

      {/* 3-col body */}
      <div className="wr-body">
        {/* LEFT — Stakeholders */}
        <div className="wr-col">
          <div className="wr-col-h">STAKEHOLDERS · {stakeholders.length} of {personaAnalysis.required.length} personas</div>
          {/* Persona coverage matrix */}
          <div className="wr-persona-matrix">
            {personaAnalysis.required.map(p => {
              const covered = personaAnalysis.covered.has(p.role);
              return (
                <div key={p.role} className={"wr-persona-pip " + (covered ? "covered" : p.critical ? "gap-crit" : "gap")} title={covered ? "covered" : p.why}>
                  <span className="wr-persona-dot">{covered ? "✓" : p.critical ? "✕" : "○"}</span>
                  <span className="wr-persona-name">{p.role}</span>
                </div>
              );
            })}
          </div>
          {personaAnalysis.criticalGaps.length > 0 && (
            <div className="wr-callout dn" style={{marginTop:8}}>
              <b>⚠ Critical gap{personaAnalysis.criticalGaps.length > 1 ? "s" : ""}:</b> {personaAnalysis.criticalGaps.map(g => g.role).join(", ")} not engaged. {personaAnalysis.criticalGaps[0].why}.
            </div>
          )}
          <div className="wr-col-divider"></div>
          {stakeholders.map((p, i) => (
            <div key={i} className="wr-person">
              <div className={"wr-person-avatar wr-sent-" + p.sentiment}>{p.name.split(" ").map(w=>w[0]).join("")}</div>
              <div className="wr-person-meta">
                <div className="wr-person-name">{p.name}</div>
                <div className="wr-person-role">{p.role}</div>
              </div>
              <div className={"wr-person-sent " + (p.sentiment === "positive" ? "up" : p.sentiment === "negative" ? "dn" : "fl")}>
                {p.sentiment === "positive" ? "▲" : p.sentiment === "negative" ? "▼" : "—"}
              </div>
              <div className="wr-person-touch">{p.lastTouch}d</div>
            </div>
          ))}
          {deal.multiThread < 3 && (
            <div className="wr-callout fl">
              ⚠ Thin coverage — only {deal.multiThread} contacts in CRM. Need EB + 1 detractor.
            </div>
          )}
        </div>

        {/* MIDDLE — Risk + activity */}
        <div className="wr-col">
          <div className="wr-col-h">RISK FACTORS · 21-day activity</div>
          <div className="wr-risks">
            {deal.riskFactors.length === 0 && <span className="wr-norisk">✓ NO ACTIVE RISK FLAGS</span>}
            {deal.riskFactors.map((f, i) => (
              <span key={i} className="wr-risk-chip">⚠ {f}</span>
            ))}
            {deal.competitor && <span className="wr-risk-chip wr-comp">vs {deal.competitor}</span>}
          </div>
          <div className="wr-act-h">ACTIVITY · last 21 days <span className="dim" style={{fontWeight:500, marginLeft:8}}>click any cell to see what's logged</span></div>
          <div className="wr-act">
            {activity.map((v, i) => {
              const daysAgo = 21 - i;
              const label = daysAgo === 0 ? "today" : daysAgo + "d ago";
              return (
                <div key={i} className="wr-act-cell drillable-cell" style={{
                  background: v === 0 ? "var(--hair)" : `rgba(255,181,71,${0.18 + v*0.18})`,
                  borderColor: v > 3 ? "var(--accent)" : "transparent"
                }}
                onClick={() => openPopout({
                  kind: "drill",
                  spec: {
                    kind: "ACTIVITY",
                    title: deal.account + " · " + label + " · " + v + " events",
                    sub: "synthetic activity feed for this day · deal " + deal.id,
                    columns: ["Type","Who","Detail","Outcome"],
                    rows: () => {
                      if (v === 0) return [];
                      const types = ["EMAIL","CALL","MEETING","NOTE","TASK","DEMO"];
                      const out = [];
                      let s = deal.id.charCodeAt(0) + i*7 + v;
                      const rng = () => { s = (s*9301+49297)%233280; return s/233280; };
                      for (let j = 0; j < v; j++) {
                        const t = types[Math.floor(rng()*types.length)];
                        out.push({
                          id: "act-" + i + "-" + j, type: t,
                          who: deal.owner,
                          detail: t === "EMAIL" ? "follow-up to " + deal.account
                                : t === "CALL"  ? Math.floor(rng()*30+5) + "m dial · " + (rng() > 0.5 ? "connected" : "voicemail")
                                : t === "MEETING" ? "discovery sync · " + Math.floor(rng()*5+2) + " attendees"
                                : t === "DEMO"  ? "product walkthrough"
                                : "internal task",
                          outcome: rng() > 0.6 ? "positive" : rng() > 0.4 ? "neutral" : "negative"
                        });
                      }
                      return out;
                    },
                    render: (a) => [
                      <span key="t" className="mono-num" style={{fontWeight:800}}>{a.type}</span>,
                      <span key="w">{a.who}</span>,
                      <span key="d" className="muted" style={{fontSize:11}}>{a.detail}</span>,
                      <span key="o" className={a.outcome === "positive" ? "up" : a.outcome === "negative" ? "dn" : "fl"}>{a.outcome}</span>
                    ],
                    rowKey: (a) => a.id
                  }
                })}
                title={label + " · " + v + " event" + (v === 1 ? "" : "s")}></div>
              );
            })}
          </div>
          <div className="wr-act-foot">
            <span>{activity.reduce((s,v) => s+v, 0)} touches</span>
            <span>·</span>
            <span>{deal.meetings} meetings</span>
            <span>·</span>
            <span>{deal.emails} emails</span>
            <span>·</span>
            <span className={deal.lastActivity > 14 ? "dn" : "dim"}>last {deal.lastActivity}d ago</span>
          </div>
          {peers && (
            <>
              <div className="wr-act-h" style={{marginTop:14}}>PEER BENCHMARK · {deal.segment} won deals</div>
              <div className="wr-peers">
                <div className="wr-peer-stat">
                  <div className="wr-peer-k">avg cycle</div>
                  <div className="wr-peer-v">{peers.avgDays}d</div>
                  <div className={"wr-peer-d " + (deal.ageDays > peers.avgDays ? "dn" : "up")}>
                    this: {deal.ageDays}d {deal.ageDays > peers.avgDays ? "(+" + (deal.ageDays - peers.avgDays) + ")" : "(-" + (peers.avgDays - deal.ageDays) + ")"}
                  </div>
                </div>
                <div className="wr-peer-stat">
                  <div className="wr-peer-k">avg ASP</div>
                  <div className="wr-peer-v">{window.RD.fmtMoneyShort(peers.avgAmt)}</div>
                  <div className={"wr-peer-d " + (deal.amount > peers.avgAmt ? "up" : "fl")}>
                    this: {window.RD.fmtMoneyShort(deal.amount)}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT — Topic Coaching Highlights */}
        <div className="wr-col wr-col-ai">
          <div className="wr-col-h">COACHING HIGHLIGHTS · {topicCoaching.length} topic{topicCoaching.length !== 1 ? "s" : ""}</div>
          <div className="wr-coaching-stack">
            {topicCoaching.map((t, i) => (
              <div key={i} className={"wr-coach-card tone-" + t.tone}>
                <div className="wr-coach-h">
                  <span className="wr-coach-topic">{t.topic}</span>
                  <span className={"wr-coach-tag " + t.tone}>{t.tone === "up" ? "ON TRACK" : t.tone === "fl" ? "WATCH" : "ACTION"}</span>
                </div>
                <div className={"wr-coach-action " + t.tone}>{t.action}</div>
                <div className="wr-coach-body">{t.body}</div>
                <div className="wr-coach-foot">
                  <span className="wr-coach-who"><b>WHO:</b> {t.who}</span>
                  <span className="wr-coach-why" title={t.why}>i</span>
                </div>
              </div>
            ))}
          </div>

          <div className="wr-actions" style={{marginTop:8}}>
            <span className="btn primary" onClick={askClaude}>ASK CLAUDE TO DRAFT</span>
            <span className="btn" onClick={() => openPopout({kind:"deal", id:deal.id})}>OPEN DEAL ↗</span>
          </div>

          <div className="wr-kpi-mini">
            <div><div className="k">PROB</div><div className="v">{Math.round(deal.probability*100)}%</div></div>
            <div><div className="k">FCST</div><div className="v"><FcstTag f={deal.forecast}/></div></div>
            <div><div className="k">WEIGHTED</div><div className="v mono-num">{window.RD.fmtMoneyShort(deal.amount * deal.probability)}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { WarRoomPage });
