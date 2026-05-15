/* =========================================================================
   ACTIVITY — Rep activity granularity at the org level
   - Channel mix per rep (email vs call vs meeting vs social vs LinkedIn)
   - Volume vs efficacy (lots of emails, low reply rate = "spamming")
   - Flow usage (Gong/Outreach sequences) — enrollment, completion, conversion
   - Overdue tasks / steps
   - Recommendations per rep
   ========================================================================= */

const { useState: useStateA, useMemo: useMemoA } = React;

// Synthesize per-rep activity data based on existing rep stats — scoped to horizon
function buildActivityData(horizon) {
  // Multipliers (days/weeks worth of activity)
  const mult = horizon === "WTD" ? 1
             : horizon === "L7D"  ? 1
             : horizon === "L30D" ? 4
             : horizon === "L90D" ? 13
             : horizon === "QTD"  ? 13
             : 4;
  const out = window.RD.REPS.map(rep => {
    let seed = rep.id.charCodeAt(rep.id.length-1) + rep.quotaQ/1000;
    const r = () => { seed = (seed*9301+49297)%233280; return seed/233280; };

    const totalActs = Math.round(rep.activitiesWk * mult);
    const emails = Math.round(totalActs * (0.55 + r()*0.30));
    const calls  = Math.round(totalActs * (0.10 + r()*0.20));
    const social = Math.round(totalActs * (0.05 + r()*0.15));
    const meetings = Math.round(rep.meetingsWk * mult);
    const linkedinMsgs = Math.round(totalActs * (0.03 + r()*0.12));

    const emailReply = 0.025 + r()*0.045;
    const callConnect = 0.10 + r()*0.18;
    const meetingHeld = 0.65 + r()*0.30;
    const socialEng = r() * 0.30;

    const flowEnrollments = Math.round((40 + r()*120) * (mult/4));
    const flowCompletion = 0.35 + r()*0.55;
    const flowReply = 0.04 + r()*0.10;

    const overdueSteps = Math.round(r() * 28);
    const overdueDeals = Math.round(r() * 12);

    // Quality flags (computed)
    const flags = [];
    if (emails > 800 && emailReply < 0.04) flags.push({ tone:"dn", msg:"High email volume + low reply rate — messaging quality issue" });
    if (emails > 600 && calls < 50) flags.push({ tone:"fl", msg:"Email-heavy · low call volume — diversify channels" });
    if (calls > 0 && callConnect < 0.12) flags.push({ tone:"fl", msg:"Call connect rate below floor — try mornings or different prefix" });
    if (social < 10) flags.push({ tone:"fl", msg:"Minimal social activity — LinkedIn voice can add 18% reply lift" });
    if (overdueSteps > 12) flags.push({ tone:"dn", msg:overdueSteps + " overdue sequence steps — task hygiene" });
    if (meetingHeld < 0.65) flags.push({ tone:"fl", msg:"Meeting held rate " + Math.round(meetingHeld*100) + "% — confirm 24h before" });
    if (flowCompletion < 0.5) flags.push({ tone:"fl", msg:"Flow completion " + Math.round(flowCompletion*100) + "% — under team avg" });
    if (emails > 400 && emailReply > 0.07) flags.push({ tone:"up", msg:"Email cadence converting · double-down on this messaging" });
    if (callConnect > 0.22) flags.push({ tone:"up", msg:"Strong call connect — share script with team" });
    if (flags.length === 0) flags.push({ tone:"up", msg:"Activity profile in band · maintain mix" });

    return {
      rep,
      emails, calls, social, meetings, linkedinMsgs,
      emailReply, callConnect, meetingHeld, socialEng,
      flowEnrollments, flowCompletion, flowReply,
      overdueSteps, overdueDeals,
      totalActs,
      flags
    };
  });
  return out;
}

function ActivityPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [horizon, setHorizon] = useStateA("L30D");
  const [filter, setFilter] = useStateA("all");
  const [sort, setSort] = useStateA({ col: "totalActs", dir: "desc" });

  const data = useMemoA(() => buildActivityData(horizon), [horizon]);

  let rows = data;
  if (filter === "overdue") rows = rows.filter(d => d.overdueSteps > 8);
  if (filter === "lowconv") rows = rows.filter(d => d.emailReply < 0.04 && d.emails > 200);
  if (filter === "spammers") rows = rows.filter(d => d.emails > 700 && d.emailReply < 0.04);
  if (filter === "rockstars") rows = rows.filter(d => d.emailReply > 0.06 && d.callConnect > 0.18);
  if (filter === "lowvol") rows = rows.filter(d => d.totalActs < 280);

  rows = [...rows].sort((a, b) => {
    const va = a[sort.col]; const vb = b[sort.col];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "number") return sort.dir === "asc" ? va - vb : vb - va;
    if (typeof va === "object" && va.name) return sort.dir === "asc" ? va.name.localeCompare(vb.name) : vb.name.localeCompare(va.name);
    return sort.dir === "asc" ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
  });

  const toggleSort = (col) => {
    setSort(s => s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" });
  };

  // Aggregates — scoped to horizon-filtered data
  const agg = useMemoA(() => {
    const sum = (k) => data.reduce((s, x) => s + x[k], 0);
    const avg = (k) => sum(k) / data.length;
    return {
      totalEmails: sum("emails"),
      totalCalls: sum("calls"),
      totalMeetings: sum("meetings"),
      totalSocial: sum("social"),
      totalOverdue: sum("overdueSteps"),
      avgEmailReply: avg("emailReply"),
      avgCallConnect: avg("callConnect"),
      avgFlowCompletion: avg("flowCompletion"),
      lowVolCount: data.filter(d => d.totalActs < 280).length,
      spammerCount: data.filter(d => d.emails > 700 && d.emailReply < 0.04).length,
      rockstarCount: data.filter(d => d.emailReply > 0.06 && d.callConnect > 0.18).length
    };
  }, [data]);

  // PERSON & TREND HIGHLIGHT CARDS
  const personOfWeek = useMemoA(() => {
    const ranked = [...data].sort((a,b) => {
      // score: weighted activity + conversion
      return ((b.emailReply * 100) + (b.callConnect * 50) + (b.meetings * 0.5))
           - ((a.emailReply * 100) + (a.callConnect * 50) + (a.meetings * 0.5));
    });
    return ranked[0];
  }, [data]);

  const biggestDrop = useMemoA(() => {
    return [...data].sort((a,b) => b.overdueSteps - a.overdueSteps)[0];
  }, [data]);

  const messagingChamp = useMemoA(() => {
    return [...data].sort((a,b) => b.emailReply - a.emailReply)[0];
  }, [data]);

  const horizonLabel = horizon === "WTD" ? "this week"
                     : horizon === "L7D" ? "last 7 days"
                     : horizon === "L30D" ? "last 30 days"
                     : horizon === "L90D" ? "last 90 days"
                     : "quarter to date";

  return (
    <>
      {/* HIGHLIGHT CARDS — person + trend specific */}
      <div className="act-highlights">
        <div className="act-hi-card act-hi-up" onClick={() => openPopout({kind:"rep", id:personOfWeek.rep.id})}>
          <div className="act-hi-icon">★</div>
          <div className="act-hi-body">
            <div className="act-hi-label">PERSON OF THE WINDOW</div>
            <div className="act-hi-name">{personOfWeek.rep.name}</div>
            <div className="act-hi-detail">
              <b className="up mono-num">{Math.round(personOfWeek.emailReply*1000)/10}%</b> reply ·
              <b className="up mono-num"> {Math.round(personOfWeek.callConnect*100)}%</b> connect ·
              <b className="mono-num"> {personOfWeek.meetings}</b> mtgs
            </div>
          </div>
        </div>
        <div className="act-hi-card act-hi-up" onClick={() => openPopout({kind:"rep", id:messagingChamp.rep.id})}>
          <div className="act-hi-icon">✉</div>
          <div className="act-hi-body">
            <div className="act-hi-label">MESSAGING CHAMPION</div>
            <div className="act-hi-name">{messagingChamp.rep.name}</div>
            <div className="act-hi-detail">
              <b className="up mono-num">{Math.round(messagingChamp.emailReply*1000)/10}%</b> reply rate on {messagingChamp.emails} emails · steal their templates
            </div>
          </div>
        </div>
        <div className={"act-hi-card " + (biggestDrop.overdueSteps > 12 ? "act-hi-dn" : "act-hi-fl")} onClick={() => openPopout({kind:"rep", id:biggestDrop.rep.id})}>
          <div className="act-hi-icon">⚠</div>
          <div className="act-hi-body">
            <div className="act-hi-label">COACHING TARGET</div>
            <div className="act-hi-name">{biggestDrop.rep.name}</div>
            <div className="act-hi-detail">
              <b className="dn mono-num">{biggestDrop.overdueSteps}</b> overdue steps · {biggestDrop.flags.find(f => f.tone !== "up")?.msg || "needs hygiene"}
            </div>
          </div>
        </div>
        <div className="act-hi-card act-hi-fl">
          <div className="act-hi-icon">📈</div>
          <div className="act-hi-body">
            <div className="act-hi-label">TREND · {horizonLabel.toUpperCase()}</div>
            <div className="act-hi-name">{agg.rockstarCount} rockstars · {agg.spammerCount} spammers</div>
            <div className="act-hi-detail">
              avg reply <b className={agg.avgEmailReply >= 0.05 ? "up mono-num" : "fl mono-num"}>{Math.round(agg.avgEmailReply*1000)/10}%</b> ·
              avg connect <b className={agg.avgCallConnect >= 0.18 ? "up mono-num" : "fl mono-num"}> {Math.round(agg.avgCallConnect*100)}%</b>
            </div>
          </div>
        </div>
      </div>

      {/* Aggregate banner */}
      <div className="agg-banner">
        <div className="agg-cell" onClick={() => setFilter("all")}>
          <div className="k">Reps Active</div>
          <div className="v">{data.length}</div>
          <div className="d dim">{horizonLabel}</div>
        </div>
        <div className="agg-cell" data-hub-focus="touches">
          <div className="k">Total Touches</div>
          <div className="v">{(agg.totalEmails + agg.totalCalls + agg.totalMeetings + agg.totalSocial).toLocaleString()}</div>
          <div className="d dim">{Math.round((agg.totalEmails + agg.totalCalls + agg.totalMeetings + agg.totalSocial)/data.length)} / rep</div>
        </div>
        <div className="agg-cell" data-hub-focus="emails">
          <div className="k">Emails</div>
          <div className="v">{agg.totalEmails.toLocaleString()}</div>
          <div className={"d mono-num " + (agg.avgEmailReply >= 0.05 ? "up" : "fl")}>{Math.round(agg.avgEmailReply*1000)/10}% reply</div>
        </div>
        <div className="agg-cell" data-hub-focus="calls">
          <div className="k">Calls</div>
          <div className="v">{agg.totalCalls.toLocaleString()}</div>
          <div className={"d mono-num " + (agg.avgCallConnect >= 0.18 ? "up" : "fl")} data-hub-focus="connect">{Math.round(agg.avgCallConnect*100)}% connect</div>
        </div>
        <div className="agg-cell">
          <div className="k">Meetings</div>
          <div className="v">{agg.totalMeetings.toLocaleString()}</div>
          <div className="d up">held rate {Math.round(data.reduce((s,d) => s+d.meetingHeld, 0)/data.length*100)}%</div>
        </div>
        <div className="agg-cell">
          <div className="k">Flow Completion</div>
          <div className="v">{Math.round(agg.avgFlowCompletion*100)}%</div>
          <div className="d dim">avg across reps</div>
        </div>
        <div className="agg-cell" onClick={() => setFilter("overdue")} style={{cursor:"pointer"}}>
          <div className="k">Overdue Steps</div>
          <div className={"v " + (agg.totalOverdue > 200 ? "dn" : "fl")}>{agg.totalOverdue}</div>
          <div className="d dim">click to filter</div>
        </div>
        <div className="agg-cell" onClick={() => setFilter("spammers")} style={{cursor:"pointer"}}>
          <div className="k">Spammers <span className="problem-dot"></span></div>
          <div className="v dn">{agg.spammerCount}</div>
          <div className="d dim">high vol · low reply</div>
        </div>
      </div>

      <Tape label="ACTIVITY TAPE"/>

      {/* Filters */}
      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>HORIZON</span>
        {["WTD","L7D","L30D","L90D","QTD"].map(h => (
          <Chip key={h} on={horizon===h} onClick={() => setHorizon(h)}>{h}</Chip>
        ))}
        <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>FILTER</span>
        <Chip on={filter==="all"} onClick={() => setFilter("all")}>ALL</Chip>
        <Chip on={filter==="rockstars"} onClick={() => setFilter("rockstars")}>★ ROCKSTARS</Chip>
        <Chip on={filter==="spammers"} onClick={() => setFilter("spammers")}><span className="problem-dot" style={{width:5,height:5,marginRight:4}}></span>SPAMMERS</Chip>
        <Chip on={filter==="lowvol"} onClick={() => setFilter("lowvol")}>LOW VOLUME</Chip>
        <Chip on={filter==="lowconv"} onClick={() => setFilter("lowconv")}>LOW CONVERSION</Chip>
        <Chip on={filter==="overdue"} onClick={() => setFilter("overdue")}>OVERDUE QUEUE</Chip>
        <span style={{flex:1}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({ _label:"Activity profile", aggregates: agg, problemReps: rows.slice(0,5).map(d => ({name: d.rep.name, emails:d.emails, calls:d.calls, reply: d.emailReply, flags: d.flags.map(f=>f.msg)})) });
          setAI(true);
        }}>ASK CLAUDE FOR COACHING PLAYS ↗</span>
      </div>

      {/* Channel mix overview */}
      <div className="act-grid">
        <div className="act-card">
          <div className="act-card-h"><span>EMAIL VOLUME</span><span className={agg.avgEmailReply >= 0.05 ? "up" : "fl"}>{Math.round(agg.avgEmailReply*1000)/10}%</span></div>
          <div className="act-card-v">{agg.totalEmails.toLocaleString()}</div>
          <div className="act-card-d">{Math.round(agg.totalEmails/data.length).toLocaleString()} / rep · reply rate floor 4%</div>
        </div>
        <div className="act-card">
          <div className="act-card-h"><span>CALL VOLUME</span><span className={agg.avgCallConnect >= 0.18 ? "up" : "fl"}>{Math.round(agg.avgCallConnect*100)}%</span></div>
          <div className="act-card-v">{agg.totalCalls.toLocaleString()}</div>
          <div className="act-card-d">{Math.round(agg.totalCalls/data.length)} / rep · connect floor 15%</div>
        </div>
        <div className="act-card">
          <div className="act-card-h"><span>MEETINGS</span><span className="up">{Math.round(data.reduce((s,d) => s+d.meetingHeld,0)/data.length*100)}%</span></div>
          <div className="act-card-v">{agg.totalMeetings.toLocaleString()}</div>
          <div className="act-card-d">{Math.round(agg.totalMeetings/data.length)} / rep · held rate</div>
        </div>
        <div className="act-card">
          <div className="act-card-h"><span>SOCIAL · LINKEDIN</span><span className="fl">{Math.round(data.reduce((s,d) => s+d.socialEng, 0)/data.length*100)}%</span></div>
          <div className="act-card-v">{agg.totalSocial.toLocaleString()}</div>
          <div className="act-card-d">{Math.round(agg.totalSocial/data.length)} / rep · engagement</div>
        </div>
      </div>

      {/* Rep activity table */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h">
          <span>REP ACTIVITY · {rows.length} REPS · {horizonLabel.toUpperCase()}</span>
          <span className="dim">click rep for full popout</span>
        </div>
        <div style={{overflow:"auto"}}>
          <table className="rr-action-table">
            <thead>
              <tr>
                <ActSortTh col="rep" sort={sort} onClick={toggleSort} align="left">Rep</ActSortTh>
                <ActSortTh col="emails" sort={sort} onClick={toggleSort}>Emails</ActSortTh>
                <ActSortTh col="emailReply" sort={sort} onClick={toggleSort}>Reply</ActSortTh>
                <ActSortTh col="calls" sort={sort} onClick={toggleSort}>Calls</ActSortTh>
                <ActSortTh col="callConnect" sort={sort} onClick={toggleSort}>Conn</ActSortTh>
                <ActSortTh col="meetings" sort={sort} onClick={toggleSort}>Meetings</ActSortTh>
                <ActSortTh col="meetingHeld" sort={sort} onClick={toggleSort}>Held</ActSortTh>
                <ActSortTh col="social" sort={sort} onClick={toggleSort}>Social</ActSortTh>
                <ActSortTh col="flowEnrollments" sort={sort} onClick={toggleSort}>Flow</ActSortTh>
                <ActSortTh col="flowCompletion" sort={sort} onClick={toggleSort}>Comp</ActSortTh>
                <ActSortTh col="overdueSteps" sort={sort} onClick={toggleSort}>Overdue</ActSortTh>
                <th style={{textAlign:"left"}}>Top Flag</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(d => {
                const topFlag = d.flags.find(f => f.tone === "dn") || d.flags.find(f => f.tone === "fl") || d.flags[0];
                const flagTone = topFlag?.tone || "dim";
                return (
                  <tr key={d.rep.id} onClick={() => openPopout({kind:"rep", id:d.rep.id})}
                      className={topFlag?.tone === "dn" ? "problem-row" : ""}>
                    <td><b>{d.rep.name}</b> <span className="dim" style={{fontSize:10}}>{d.rep.pod.replace("Pod ","").split(" — ")[0]}</span></td>
                    <td className="num">{d.emails}</td>
                    <td className={"mono-num " + (d.emailReply >= 0.06 ? "up" : d.emailReply >= 0.04 ? "fl" : "dn")}>{Math.round(d.emailReply*1000)/10}%</td>
                    <td className="num">{d.calls}</td>
                    <td className={"mono-num " + (d.callConnect >= 0.20 ? "up" : d.callConnect >= 0.15 ? "fl" : "dn")}>{Math.round(d.callConnect*100)}%</td>
                    <td className="num">{d.meetings}</td>
                    <td className={"mono-num " + (d.meetingHeld >= 0.75 ? "up" : "fl")}>{Math.round(d.meetingHeld*100)}%</td>
                    <td className="num">{d.social}</td>
                    <td className="num">{d.flowEnrollments}</td>
                    <td className={"mono-num " + (d.flowCompletion >= 0.7 ? "up" : d.flowCompletion >= 0.5 ? "fl" : "dn")}>{Math.round(d.flowCompletion*100)}%</td>
                    <td className={"mono-num " + (d.overdueSteps > 12 ? "dn" : d.overdueSteps > 5 ? "fl" : "dim")}>{d.overdueSteps}</td>
                    <td className={"muted " + flagTone} style={{fontSize:10, maxWidth:260, whiteSpace:"normal"}}>
                      <span className={"signal-ico " + flagTone}>{flagTone === "up" ? "▲" : flagTone === "dn" ? "▼" : "—"}</span> {topFlag?.msg || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Coaching recommendations */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h"><span>COACHING RECOMMENDATIONS · {rows.filter(d => d.flags.some(f => f.tone !== "up")).length} REPS WITH SIGNALS</span></div>
        <div style={{padding:"6px 14px"}}>
          {rows.filter(d => d.flags.some(f => f.tone !== "up")).slice(0, 8).map(d => (
            <div key={d.rep.id} className="rec-row" onClick={() => openPopout({kind:"rep", id:d.rep.id})}>
              <div className="rec-name"><b>{d.rep.name}</b> <span className="dim">{d.rep.pod}</span></div>
              <div className="rec-flags">
                {d.flags.filter(f => f.tone !== "up").slice(0,3).map((f, i) => (
                  <span key={i} className={"flag-chip flag-" + f.tone}>
                    {f.tone === "dn" ? "▼" : "—"} {f.msg}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// Sortable th helper
function ActSortTh({ col, sort, onClick, align, children }) {
  const isOn = sort.col === col;
  return (
    <th onClick={() => onClick(col)} style={{cursor:"pointer", textAlign: align || "right", color: isOn ? "var(--accent)" : undefined, userSelect:"none"}}>
      {children}{isOn && <span> {sort.dir === "asc" ? "▲" : "▼"}</span>}
    </th>
  );
}

Object.assign(window, { ActivityPage, ActSortTh });
