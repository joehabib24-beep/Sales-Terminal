/* =========================================================================
   TIME MACHINE + ANOMALY FEED
   - Scrub through last 12 weeks of synthetic pipeline history
   - Auto-play advances 1 week / N ms
   - Anomaly feed flags weird movements as you scrub
   ========================================================================= */

const { useState: useStateT, useEffect: useEffectT, useMemo: useMemoT, useRef: useRefT } = React;

const WEEKS = 12;

// Build a deterministic event timeline from the existing deal data
function buildTimeline(deals) {
  const ev = [];
  deals.forEach((d, idx) => {
    let seed = idx * 17 + (d.amount % 1000) + d.id.length;
    const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    // 'createdWeek' — when deal entered pipeline within window (0..WEEKS-1; -∞ if older)
    const createdWeek = WEEKS - Math.ceil(d.ageDays / 7);
    const visibleCreated = Math.max(0, createdWeek);

    // CREATED
    if (createdWeek >= 0 && createdWeek < WEEKS) {
      ev.push({ week: createdWeek, type: "created", dealId: d.id, account: d.account, owner: d.owner, amount: d.amount, segment: d.segment });
    }

    // STAGE ADVANCES — distribute across visible weeks based on stageIdx
    const stageIdx = window.RD.STAGES.indexOf(d.stage);
    const winning = !d.stage.startsWith("Closed");
    const targetIdx = d.stage === "Closed Won" ? 5 : d.stage === "Closed Lost" ? -1 : stageIdx;

    if (targetIdx > 0) {
      const span = Math.max(1, WEEKS - 1 - visibleCreated);
      for (let s = 0; s < targetIdx; s++) {
        const w = visibleCreated + Math.floor((s + 1) * span / (targetIdx + 1));
        if (w >= 0 && w < WEEKS) {
          ev.push({
            week: w, type: "advance", dealId: d.id, account: d.account, owner: d.owner,
            fromStage: window.RD.STAGES[s], toStage: window.RD.STAGES[s+1],
            amount: d.amount, segment: d.segment
          });
        }
      }
    }

    // SLIP
    if (d.slippedQ && visibleCreated < WEEKS - 1) {
      const w = visibleCreated + Math.floor(r() * (WEEKS - visibleCreated));
      if (w >= 0 && w < WEEKS) {
        ev.push({ week: w, type: "slip", dealId: d.id, account: d.account, owner: d.owner, amount: d.amount, segment: d.segment, detail: "pushed to next Q" });
      }
    }

    // AMOUNT CHANGE (rare)
    if (r() > 0.86 && !d.stage.startsWith("Closed")) {
      const delta = (r() > 0.55 ? 0.42 : -0.31) * d.amount;
      const w = visibleCreated + Math.floor(r() * Math.max(1, WEEKS - visibleCreated));
      if (w >= 0 && w < WEEKS) {
        ev.push({ week: w, type: "amount", dealId: d.id, account: d.account, owner: d.owner, amount: d.amount, segment: d.segment, delta });
      }
    }

    // WON / LOST — close event at week computed from closeOffset (negative → in past)
    if (d.stage === "Closed Won") {
      const w = WEEKS - 1 - Math.max(0, Math.floor(-d.closeOffset / 7));
      if (w >= 0 && w < WEEKS) ev.push({ week: w, type: "won", dealId: d.id, account: d.account, owner: d.owner, amount: d.amount, segment: d.segment });
    } else if (d.stage === "Closed Lost") {
      const w = WEEKS - 1 - Math.max(0, Math.floor(-d.closeOffset / 7));
      if (w >= 0 && w < WEEKS) ev.push({ week: w, type: "lost", dealId: d.id, account: d.account, owner: d.owner, amount: d.amount, segment: d.segment, competitor: d.competitor });
    }
  });
  return ev.sort((a, b) => a.week - b.week);
}

// Detect anomalies up to and including a given week.
function detectAnomalies(events, throughWeek) {
  const byDeal = {};
  events.filter(e => e.week <= throughWeek).forEach(e => {
    (byDeal[e.dealId] = byDeal[e.dealId] || []).push(e);
  });
  const anoms = [];
  Object.entries(byDeal).forEach(([dealId, evs]) => {
    // multi-stage jump (2+ stages in 1 week)
    const byWeek = {};
    evs.forEach(e => { if (e.type === "advance") (byWeek[e.week] = byWeek[e.week] || []).push(e); });
    Object.entries(byWeek).forEach(([w, arr]) => {
      if (arr.length >= 2) {
        anoms.push({ severity: "WARN", week: +w, type: "JUMP", dealId,
          label: arr[0].account + " · " + arr.length + "-stage jump in 1 week",
          detail: arr[0].fromStage + " → " + arr[arr.length-1].toStage });
      }
    });
    // same-week advance + amount change
    evs.forEach(e => {
      if (e.type === "amount") {
        const sameWeekAdv = evs.find(x => x.type === "advance" && x.week === e.week);
        if (sameWeekAdv) {
          anoms.push({ severity: "CRIT", week: e.week, type: "AMT", dealId,
            label: e.account + " · amount " + (e.delta > 0 ? "+" : "") + window.RD.fmtMoneyShort(Math.abs(e.delta)) + " same week as stage move",
            detail: "to " + sameWeekAdv.toStage });
        } else if (Math.abs(e.delta) > 200000) {
          anoms.push({ severity: "WARN", week: e.week, type: "AMT", dealId,
            label: e.account + " · amount " + (e.delta > 0 ? "+" : "−") + window.RD.fmtMoneyShort(Math.abs(e.delta)),
            detail: ">$200K shift, no stage move" });
        }
      }
    });
    // slip + already advanced — push pattern
    const hadAdv = evs.some(e => e.type === "advance");
    const slip = evs.find(e => e.type === "slip");
    if (hadAdv && slip) {
      anoms.push({ severity: "WARN", week: slip.week, type: "PUSH", dealId,
        label: slip.account + " · " + slip.detail,
        detail: "after " + evs.filter(e=>e.type==="advance").length + " advances" });
    }
    // stuck — last advance >5 weeks ago and not closed
    const lastAdv = evs.filter(e => e.type === "advance").map(e=>e.week).reduce((a,b)=>Math.max(a,b), -1);
    const closed = evs.some(e => e.type === "won" || e.type === "lost");
    if (!closed && lastAdv >= 0 && throughWeek - lastAdv > 5) {
      anoms.push({ severity: "WARN", week: throughWeek, type: "STUCK", dealId,
        label: evs[0].account + " · stuck " + (throughWeek - lastAdv) + " weeks",
        detail: "no advance since W" + (lastAdv+1) });
    }
  });
  return anoms.sort((a, b) => b.week - a.week || (a.severity === "CRIT" ? -1 : 1));
}

// Compute snapshot at end of week w (cumulative)
function snapshotAt(events, w) {
  const byDeal = {};
  events.filter(e => e.week <= w).forEach(e => {
    if (!byDeal[e.dealId]) byDeal[e.dealId] = { stage: "Discovery", amount: 0, closed: false, won: false };
    const s = byDeal[e.dealId];
    if (e.type === "created") { s.amount = e.amount; s.stage = "Discovery"; s.segment = e.segment; }
    if (e.type === "advance") { s.stage = e.toStage; }
    if (e.type === "amount") s.amount += e.delta;
    if (e.type === "won") { s.closed = true; s.won = true; s.stage = "Closed Won"; }
    if (e.type === "lost") { s.closed = true; s.stage = "Closed Lost"; }
  });
  const states = Object.values(byDeal);
  const open = states.filter(s => !s.closed);
  const won = states.filter(s => s.won);
  // stage counts
  const stages = ["Discovery","SQL","Proposal","Negotiation","Verbal"];
  const stageDist = stages.map(stage => {
    const inStage = open.filter(s => s.stage === stage);
    return { stage, count: inStage.length, amount: inStage.reduce((s,x) => s+x.amount, 0) };
  });
  return {
    openCount: open.length,
    openAmt: open.reduce((s, x) => s+x.amount, 0),
    wonCount: won.length,
    wonAmt: won.reduce((s, x) => s+x.amount, 0),
    stageDist
  };
}

// ---- main page ----------------------------------------------------------
function TimeMachinePage() {
  const { openPopout, setAIContext, setAI } = useApp();

  const events = useMemoT(() => buildTimeline(window.RD.DEALS), []);

  const [week, setWeek] = useStateT(WEEKS - 1);
  const [playing, setPlaying] = useStateT(false);
  const [speed, setSpeed] = useStateT(900); // ms / step
  const [filter, setFilter] = useStateT("ALL");

  // auto-play
  useEffectT(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setWeek(w => w >= WEEKS - 1 ? 0 : w + 1);
    }, speed);
    return () => clearInterval(t);
  }, [playing, speed]);

  // Keyboard
  useEffectT(() => {
    const h = (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === " ") { e.preventDefault(); setPlaying(p => !p); }
      else if (e.key === "ArrowRight") setWeek(w => Math.min(WEEKS - 1, w + 1));
      else if (e.key === "ArrowLeft")  setWeek(w => Math.max(0, w - 1));
      else if (e.key === "Home") setWeek(0);
      else if (e.key === "End")  setWeek(WEEKS - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const snap = useMemoT(() => snapshotAt(events, week), [events, week]);
  const prevSnap = useMemoT(() => week > 0 ? snapshotAt(events, week - 1) : null, [events, week]);

  const weekEvents = useMemoT(() => events.filter(e => e.week === week), [events, week]);

  // anomalies through this week, but emphasize current
  const anomalies = useMemoT(() => {
    const all = detectAnomalies(events, week);
    return all.filter(a => filter === "ALL" || a.type === filter);
  }, [events, week, filter]);
  const currentAnoms = anomalies.filter(a => a.week === week);
  const recentAnoms  = anomalies.filter(a => a.week < week && a.week >= week - 2);

  // synthetic week date label — anchor "now" at 2026-05-14
  const weekLabel = (w) => {
    const d = new Date(2026, 4, 14);
    d.setDate(d.getDate() - (WEEKS - 1 - w) * 7);
    return ("W" + (w+1)) + " · " + ("" + (d.getMonth()+1)).padStart(2,"0") + "/" + ("" + d.getDate()).padStart(2,"0");
  };

  const maxStageAmt = Math.max(...snap.stageDist.map(s => s.amount), 1);

  return (
    <>
      {/* Scrubber */}
      <div className="tm-scrub">
        <div className="tm-scrub-l">
          <span className="amber" style={{fontWeight:800, letterSpacing:".12em", fontSize:11}}>T-MACHINE</span>
          <span className="dim" style={{fontSize:10}}>· {WEEKS}-week replay</span>
        </div>
        <div className="tm-scrub-track" onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const w = Math.round(((e.clientX - rect.left) / rect.width) * (WEEKS - 1));
          setWeek(Math.max(0, Math.min(WEEKS - 1, w)));
        }}>
          {Array.from({length: WEEKS}, (_, i) => (
            <div key={i} className={"tm-tick" + (i === week ? " on" : "") + (i < week ? " past" : "")}>
              <div className="tm-tick-bar"></div>
              <div className="tm-tick-l">{i === 0 || i === WEEKS-1 || i === week ? weekLabel(i) : "·"}</div>
            </div>
          ))}
          <div className="tm-playhead" style={{left: (week / (WEEKS-1)) * 100 + "%"}}>
            <div className="tm-playhead-flag">{weekLabel(week)}</div>
          </div>
        </div>
        <div className="tm-scrub-r">
          <span className="btn" onClick={() => setWeek(Math.max(0, week-1))}>◀</span>
          <span className="btn primary" onClick={() => setPlaying(p => !p)} style={{minWidth:64}}>{playing ? "⏸ PAUSE" : "▶ PLAY"}</span>
          <span className="btn" onClick={() => setWeek(Math.min(WEEKS-1, week+1))}>▶</span>
          <select value={speed} onChange={e => setSpeed(+e.target.value)} className="tm-speed">
            <option value="2400">0.4×</option>
            <option value="1400">0.7×</option>
            <option value="900">1×</option>
            <option value="500">1.8×</option>
            <option value="220">4×</option>
          </select>
        </div>
      </div>

      {/* Snapshot row */}
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(6, 1fr)"}}>
        <div className="kpi-cell"><div className="k">Week</div><div className="v">{weekLabel(week)}</div></div>
        <div className="kpi-cell">
          <div className="k">Open Deals</div>
          <div className="v">{snap.openCount}</div>
          {prevSnap && <div className={"d " + (snap.openCount - prevSnap.openCount > 0 ? "up" : snap.openCount - prevSnap.openCount < 0 ? "dn" : "dim")}>
            {snap.openCount - prevSnap.openCount > 0 ? "▲ +" : snap.openCount === prevSnap.openCount ? "— " : "▼ "}{Math.abs(snap.openCount - prevSnap.openCount)}
          </div>}
        </div>
        <div className="kpi-cell">
          <div className="k">Open Pipe</div>
          <div className="v">{window.RD.fmtMoneyShort(snap.openAmt)}</div>
          {prevSnap && <div className={"d " + (snap.openAmt - prevSnap.openAmt > 0 ? "up" : snap.openAmt - prevSnap.openAmt < 0 ? "dn" : "dim")}>
            {snap.openAmt - prevSnap.openAmt > 0 ? "▲ +" : snap.openAmt === prevSnap.openAmt ? "— " : "▼ −"}{window.RD.fmtMoneyShort(Math.abs(snap.openAmt - prevSnap.openAmt))}
          </div>}
        </div>
        <div className="kpi-cell">
          <div className="k">Won QTD</div>
          <div className="v up">{snap.wonCount}</div>
          <div className="d dim mono-num">{window.RD.fmtMoneyShort(snap.wonAmt)}</div>
        </div>
        <div className="kpi-cell">
          <div className="k">This Week Events</div>
          <div className="v">{weekEvents.length}</div>
          <div className="d dim">{weekEvents.filter(e=>e.type==="created").length} new · {weekEvents.filter(e=>e.type==="won").length} won</div>
        </div>
        <div className={"kpi-cell" + (currentAnoms.length > 0 ? " problem" : "")}>
          <div className="k">Anomalies {currentAnoms.length > 0 && <span className="problem-dot"></span>}</div>
          <div className={"v " + (currentAnoms.length > 0 ? "dn" : "up")}>{currentAnoms.length}</div>
          <div className="d dim">this week</div>
        </div>
      </div>

      <div className="tm-body">
        {/* LEFT — stage balance snapshot */}
        <div className="tm-panel">
          <div className="tm-panel-h"><span>STAGE BALANCE · {weekLabel(week)}</span><span className="dim">open pipe</span></div>
          {snap.stageDist.map(s => {
            const pw = (s.amount / maxStageAmt) * 100;
            const prev = prevSnap?.stageDist.find(p => p.stage === s.stage);
            const delta = prev ? s.amount - prev.amount : 0;
            return (
              <div key={s.stage} className="bar-row">
                <span className="bar-label">{s.stage}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{width: pw + "%"}}></div>
                </div>
                <span className="bar-num">
                  {window.RD.fmtMoneyShort(s.amount)} <span className="dim">({s.count})</span>
                  {delta !== 0 && <span className={delta > 0 ? "up" : "dn"} style={{marginLeft:6, fontSize:9}}>
                    {delta > 0 ? "▲" : "▼"}{window.RD.fmtMoneyShort(Math.abs(delta))}
                  </span>}
                </span>
              </div>
            );
          })}
          <div style={{marginTop:10, paddingTop:8, borderTop:"1px solid var(--hair)", fontSize:10.5, color:"var(--muted)"}}>
            <b className="mono-num">{weekEvents.length}</b> events this week ·
            <b className="up mono-num"> {weekEvents.filter(e=>e.type==="advance").length}</b> advance ·
            <b className="dn mono-num"> {weekEvents.filter(e=>e.type==="slip").length}</b> slip ·
            <b className="up mono-num"> {weekEvents.filter(e=>e.type==="won").length}</b> won ·
            <b className="dn mono-num"> {weekEvents.filter(e=>e.type==="lost").length}</b> lost
          </div>
        </div>

        {/* MIDDLE — week movements list */}
        <div className="tm-panel">
          <div className="tm-panel-h"><span>MOVEMENTS · {weekLabel(week)}</span><span className="dim">{weekEvents.length} events</span></div>
          <div className="tm-events">
            {weekEvents.length === 0 && <div className="tm-empty">quiet week — no recorded movements</div>}
            {weekEvents.slice(0, 30).map((e, i) => {
              const cls = e.type === "won" ? "up"
                       : e.type === "lost" ? "dn"
                       : e.type === "slip" ? "fl"
                       : e.type === "advance" ? "amber"
                       : e.type === "amount" ? (e.delta > 0 ? "up" : "dn")
                       : "dim";
              return (
                <div key={i} className="tm-evt" onClick={() => openPopout({kind:"deal", id:e.dealId})}>
                  <span className={"tm-evt-type " + cls}>
                    {e.type === "created" ? "+NEW" : e.type === "advance" ? " ADV" : e.type === "slip" ? "SLIP" : e.type === "won" ? " WON" : e.type === "lost" ? "LOST" : " AMT"}
                  </span>
                  <span className="tm-evt-acct"><b>{e.account}</b></span>
                  <span className="tm-evt-detail dim">
                    {e.type === "advance" ? e.fromStage + " → " + e.toStage
                      : e.type === "slip" ? e.detail
                      : e.type === "amount" ? (e.delta > 0 ? "+" : "−") + window.RD.fmtMoneyShort(Math.abs(e.delta))
                      : e.type === "lost" ? (e.competitor ? "to " + e.competitor : "no decision")
                      : window.RD.fmtMoneyShort(e.amount)}
                  </span>
                  <span className="tm-evt-owner dim">{e.owner}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT — anomaly feed */}
        <div className="tm-panel tm-anoms">
          <div className="tm-panel-h">
            <span>ANOMALY FEED</span>
            <span className="dim">{currentAnoms.length} new · {anomalies.length} total</span>
          </div>
          <div className="tm-anom-filter">
            {["ALL","JUMP","AMT","PUSH","STUCK"].map(f => (
              <span key={f} className={"chip" + (filter === f ? " on" : "")} onClick={() => setFilter(f)}>{f}</span>
            ))}
          </div>
          <div className="tm-anom-list">
            {currentAnoms.length === 0 && recentAnoms.length === 0 && (
              <div className="tm-empty">no anomalies detected in this window</div>
            )}
            {currentAnoms.map((a, i) => (
              <AnomalyRow key={"c"+i} a={a} current weekLabel={weekLabel} openPopout={openPopout}/>
            ))}
            {recentAnoms.length > 0 && currentAnoms.length > 0 && (
              <div className="tm-anom-divider">EARLIER · 2 WEEKS PRIOR</div>
            )}
            {recentAnoms.map((a, i) => (
              <AnomalyRow key={"r"+i} a={a} weekLabel={weekLabel} openPopout={openPopout}/>
            ))}
          </div>
          <div className="tm-anom-foot">
            <span className="btn primary" style={{width:"100%", textAlign:"center"}} onClick={() => {
              setAIContext({
                _label: "Anomalies through " + weekLabel(week),
                week: weekLabel(week),
                anomalies: anomalies.slice(0, 12).map(a => ({ type: a.type, label: a.label, detail: a.detail, week: weekLabel(a.week) }))
              });
              setAI(true);
            }}>ASK CLAUDE TO PRIORITIZE →</span>
          </div>
        </div>
      </div>

      {/* TREND ROW — fills empty space with cross-week analysis */}
      <div className="tm-trend-row">
        <div className="tm-panel">
          <div className="tm-panel-h"><span>CUMULATIVE WINS · 12W</span><span className="dim">$ booked over time</span></div>
          <TMCumulativeWins events={events} weekLabel={weekLabel} currentWeek={week}/>
        </div>
        <div className="tm-panel">
          <div className="tm-panel-h"><span>STAGE TRANSITIONS · {weekLabel(week)}</span><span className="dim">from → to</span></div>
          <TMStageTransitions events={events} week={week}/>
        </div>
        <div className="tm-panel">
          <div className="tm-panel-h"><span>TOP MOVERS · {weekLabel(week)}</span><span className="dim">biggest $ moves</span></div>
          <TMTopMovers events={events} week={week} openPopout={openPopout}/>
        </div>
      </div>
    </>
  );
}

function AnomalyRow({ a, current, weekLabel, openPopout }) {
  const ico = { JUMP: "⤴", AMT: "Δ", PUSH: "↪", STUCK: "⏸" }[a.type] || "•";
  return (
    <div className={"tm-anom" + (current ? " tm-anom-now" : "") + (a.severity === "CRIT" ? " crit" : "")}
         onClick={() => openPopout({kind:"deal", id:a.dealId})}>
      <span className={"tm-anom-ico " + (a.severity === "CRIT" ? "dn" : "fl")}>{ico}</span>
      <div className="tm-anom-body">
        <div className="tm-anom-label">{a.label}</div>
        <div className="tm-anom-detail dim">{a.detail} · {weekLabel(a.week)}</div>
      </div>
      <span className={"tm-anom-sev " + (a.severity === "CRIT" ? "dn" : "fl")}>{a.severity}</span>
    </div>
  );
}

Object.assign(window, { TimeMachinePage });


// ---- Cumulative wins curve ---------------------------------------------
function TMCumulativeWins({ events, weekLabel, currentWeek }) {
  const w = 380, h = 130, pad = { l: 50, r: 14, t: 14, b: 24 };
  const data = [];
  let acc = 0;
  for (let i = 0; i < WEEKS; i++) {
    const wonAmt = events.filter(e => e.week === i && e.type === "won").reduce((s,e) => s+e.amount, 0);
    acc += wonAmt;
    data.push({ week: i, won: wonAmt, cumulative: acc });
  }
  const maxV = Math.max(...data.map(d => d.cumulative), 1);
  const xOf = (i) => pad.l + (i / (WEEKS-1)) * (w - pad.l - pad.r);
  const yOf = (v) => pad.t + (1 - v/maxV) * (h - pad.t - pad.b);
  const pts = data.map(d => xOf(d.week) + "," + yOf(d.cumulative)).join(" ");
  const fillPts = pad.l + "," + (h-pad.b) + " " + pts + " " + xOf(WEEKS-1) + "," + (h-pad.b);
  return React.createElement("svg", { viewBox: "0 0 " + w + " " + h, style: {width:"100%", height:140, display:"block"} },
    [0,1,2,3].map(i => {
      const y = pad.t + (i/3) * (h - pad.t - pad.b);
      return React.createElement("line", {key:i, x1:pad.l, x2:w-pad.r, y1:y, y2:y, stroke:"var(--hair)", strokeDasharray:"2 4"});
    }),
    [0,1,2,3].map(i => {
      const v = maxV * (1 - i/3);
      return React.createElement("text", {key:"l"+i, x:pad.l-6, y:pad.t + (i/3)*(h-pad.t-pad.b) + 3, fontSize:9, fill:"var(--dim)", textAnchor:"end", fontFamily:"JetBrains Mono"}, window.RD.fmtMoneyShort(v));
    }),
    React.createElement("polygon", {points:fillPts, fill:"var(--green)", opacity:0.10}),
    React.createElement("polyline", {points:pts, fill:"none", stroke:"var(--green)", strokeWidth:2}),
    data.map(d => React.createElement("circle", {key:"c"+d.week, cx:xOf(d.week), cy:yOf(d.cumulative), r: d.week === currentWeek ? 5 : 2.5, fill:"var(--green)", stroke:"var(--bg)", strokeWidth: d.week === currentWeek ? 2 : 0})),
    React.createElement("line", {x1:xOf(currentWeek), x2:xOf(currentWeek), y1:pad.t, y2:h-pad.b, stroke:"var(--accent)", strokeDasharray:"3 3", opacity:0.55}),
    React.createElement("text", {x:xOf(currentWeek), y:pad.t + 10, fontSize:9, fill:"var(--accent)", textAnchor:"middle", fontFamily:"JetBrains Mono", fontWeight:800}, "NOW")
  );
}
window.TMCumulativeWins = TMCumulativeWins;

// ---- Stage transitions for the week ------------------------------------
function TMStageTransitions({ events, week }) {
  const matrix = {};
  events.filter(e => e.week === week && (e.type === "advance" || e.type === "won" || e.type === "lost")).forEach(e => {
    const from = e.fromStage || (e.type === "won" ? "Verbal" : e.type === "lost" ? "Negotiation" : "");
    const to   = e.toStage   || (e.type === "won" ? "Closed Won" : e.type === "lost" ? "Closed Lost" : "");
    const k = from + "→" + to;
    matrix[k] = (matrix[k] || 0) + 1;
  });
  const transitions = Object.entries(matrix).map(([k, n]) => ({ k, n })).sort((a,b) => b.n - a.n).slice(0, 8);
  return React.createElement("div", {style:{padding:"4px 0", display:"flex", flexDirection:"column", gap:5}},
    transitions.length === 0
      ? React.createElement("div", {className:"tm-empty"}, "no stage transitions this week")
      : transitions.map(t => {
        const [from, to] = t.k.split("→");
        const tone = to === "Closed Won" ? "up" : to === "Closed Lost" ? "dn" : "fl";
        return React.createElement("div", {key:t.k, className:"tm-trans-row"},
          React.createElement("span", {className:"tm-trans-from"}, from),
          React.createElement("span", {className:"tm-trans-arrow " + tone}, "→"),
          React.createElement("span", {className:"tm-trans-to"}, to),
          React.createElement("div", {className:"tm-trans-bar"},
            React.createElement("div", {className:"tm-trans-fill", style:{width: Math.min(100, t.n*20) + "%", background: tone === "up" ? "var(--green)" : tone === "dn" ? "var(--red)" : "var(--accent)"}})
          ),
          React.createElement("span", {className:"tm-trans-n mono-num"}, t.n)
        );
      })
  );
}
window.TMStageTransitions = TMStageTransitions;

// ---- Top movers for the week -------------------------------------------
function TMTopMovers({ events, week, openPopout }) {
  const weekEvs = events.filter(e => e.week === week && e.type !== "created");
  const sorted = [...weekEvs].sort((a,b) => b.amount - a.amount).slice(0, 6);
  return React.createElement("div", {style:{display:"flex", flexDirection:"column", gap:4, padding:"4px 0"}},
    sorted.length === 0
      ? React.createElement("div", {className:"tm-empty"}, "no movers this week")
      : sorted.map((e, i) => {
        const cls = e.type === "won" ? "up" : e.type === "lost" ? "dn" : e.type === "slip" ? "fl" : "amber";
        return React.createElement("div", {key:i, className:"tm-mover-row", onClick:() => openPopout({kind:"deal", id:e.dealId})},
          React.createElement("span", {className:"tm-mover-tag " + cls}, e.type.toUpperCase()),
          React.createElement("span", {className:"tm-mover-acct"}, React.createElement("b", null, e.account)),
          React.createElement("span", {className:"tm-mover-amt mono-num"}, window.RD.fmtMoneyShort(e.amount))
        );
      })
  );
}
window.TMTopMovers = TMTopMovers;
