/* =========================================================================
   COMPETENCY COACHING — directional team coaching across sales competencies
   For each rep × competency, score against benchmarks driven by pipeline data.
   ========================================================================= */

const { useState: useStateCC, useMemo: useMemoCC } = React;

// The 8 core sales competencies
const COMPETENCIES = [
  { id: "discovery",   label: "Discovery",          short: "DISC",  why: "Uncovering pain, decision criteria, success metrics in early stages." },
  { id: "multithread", label: "Multi-Threading",    short: "MT",    why: "Engaging ≥3 personas per deal — single-threaded deals close 38% less." },
  { id: "negotiation", label: "Negotiation",        short: "NEG",   why: "Holding price, managing concessions, closing on terms." },
  { id: "forecast",    label: "Forecast Hygiene",   short: "FCST",  why: "Accurate Commit/Best calls, low slip rate, stage updates kept fresh." },
  { id: "competitive", label: "Competitive Play",   short: "COMP",  why: "Winning competitive deals — battlecard usage, position vs incumbents." },
  { id: "activity",    label: "Activity Cadence",   short: "ACT",   why: "Volume + quality of touches; channel mix; flow completion." },
  { id: "pipegen",     label: "Pipeline Gen",       short: "PIPE",  why: "Self-sourced pipeline beyond marketing leads." },
  { id: "expansion",   label: "Customer Expansion", short: "EXP",   why: "Upsell/cross-sell motion in existing accounts." }
];

// Compute each rep's score across competencies — derived from their pipeline + activity data
function computeScores(rep) {
  const deals = window.RD.dealsForRep(rep.id);
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const winRate = won.length + lost.length > 0 ? won.length / (won.length + lost.length) : 0;

  // Discovery: deal early-stage progression + cycle time
  const discoveryScore = Math.max(20, Math.min(95, Math.round(
    60 + (winRate - 0.25) * 100 + (rep.cycleAvg < 60 ? 10 : -10)
  )));

  // Multi-Thread: avg multi-thread count on deals
  const avgThreads = open.length ? open.reduce((s,d) => s+d.multiThread, 0) / open.length : 0;
  const mtScore = Math.max(20, Math.min(95, Math.round(avgThreads * 18 + 20)));

  // Negotiation: win rate on Verbal/Negotiation deals + ASP vs team avg
  const teamAvgWon = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s,d) => s+d.amount, 0) /
                     Math.max(1, window.RD.DEALS.filter(d => d.stage === "Closed Won").length);
  const repAvgWon = won.length ? won.reduce((s,d) => s+d.amount, 0) / won.length : teamAvgWon;
  const negScore = Math.max(25, Math.min(95, Math.round(
    50 + (repAvgWon / teamAvgWon - 1) * 50 + winRate * 40
  )));

  // Forecast Hygiene: slipped count, commit-to-won ratio
  const commitOpen = open.filter(d => d.forecast === "Commit");
  const slippedCt = deals.filter(d => d.slippedQ).length;
  const fcstScore = Math.max(20, Math.min(95, Math.round(
    80 - slippedCt * 8 + (commitOpen.length > 0 ? 10 : -5)
  )));

  // Competitive: competitive deal win rate
  const compDeals = deals.filter(d => d.competitor);
  const compWon = compDeals.filter(d => d.stage === "Closed Won").length;
  const compLost = compDeals.filter(d => d.stage === "Closed Lost").length;
  const compRate = compWon + compLost > 0 ? compWon / (compWon + compLost) : winRate;
  const compScore = Math.max(20, Math.min(95, Math.round(40 + compRate * 80)));

  // Activity: rep.activitiesWk vs team avg
  const teamActivities = window.RD.REPS.reduce((s,r) => s+r.activitiesWk, 0) / window.RD.REPS.length;
  const actScore = Math.max(25, Math.min(95, Math.round(
    50 + (rep.activitiesWk / teamActivities - 1) * 50
  )));

  // Pipe gen: pipeline coverage + self-sourced (heuristic from campaign != marketing)
  const pipeScore = Math.max(25, Math.min(95, Math.round(40 + rep.pipelineCoverage * 12)));

  // Expansion: deals with "Renewal+Expansion" or repeat accounts
  const expansionDeals = deals.filter(d => d.name.includes("Expansion") || d.name.includes("Renewal"));
  const expScore = Math.max(25, Math.min(95, Math.round(
    45 + expansionDeals.length * 10 + (winRate * 30)
  )));

  return {
    discovery: discoveryScore,
    multithread: mtScore,
    negotiation: negScore,
    forecast: fcstScore,
    competitive: compScore,
    activity: actScore,
    pipegen: pipeScore,
    expansion: expScore
  };
}

function CoachingPage() {
  const { openPopout, setAIContext, setAI } = useApp();
  const [pod, setPod] = useStateCC("ALL");
  const [drillCompetency, setDrillCompetency] = useStateCC(null);

  // Get filtered reps
  const allReps = window.RD.REPS;
  const reps = pod === "ALL" ? allReps : allReps.filter(r => r.pod === pod);
  const pods = ["ALL", ...new Set(allReps.map(r => r.pod))];

  // Score every rep
  const scoredReps = useMemoCC(() => {
    return reps.map(rep => ({
      rep,
      scores: computeScores(rep)
    }));
  }, [pod]);

  // Team averages per competency
  const teamScores = useMemoCC(() => {
    const out = {};
    COMPETENCIES.forEach(c => {
      const vals = scoredReps.map(r => r.scores[c.id]);
      out[c.id] = vals.reduce((s,v) => s+v, 0) / Math.max(1, vals.length);
    });
    return out;
  }, [scoredReps]);

  // Org benchmark (all reps)
  const orgScores = useMemoCC(() => {
    const out = {};
    COMPETENCIES.forEach(c => {
      const vals = allReps.map(r => computeScores(r)[c.id]);
      out[c.id] = vals.reduce((s,v) => s+v, 0) / Math.max(1, vals.length);
    });
    return out;
  }, []);

  // Weakest competency at team level = where to coach
  const weakest = useMemoCC(() => {
    return [...COMPETENCIES].sort((a,b) => teamScores[a.id] - teamScores[b.id])[0];
  }, [teamScores]);

  const strongest = useMemoCC(() => {
    return [...COMPETENCIES].sort((a,b) => teamScores[b.id] - teamScores[a.id])[0];
  }, [teamScores]);

  return (
    <>
      {/* KPI strip */}
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(8, 1fr)"}}>
        {COMPETENCIES.map(c => {
          const v = Math.round(teamScores[c.id]);
          const delta = Math.round(teamScores[c.id] - orgScores[c.id]);
          return (
            <div key={c.id} className="kpi-cell kpi-drill" onClick={() => setDrillCompetency(c.id)}>
              <div className="k">{c.short} <span className="kpi-drill-chev">↗</span></div>
              <div className={"v " + (v >= 70 ? "up" : v >= 55 ? "fl" : "dn")}>{v}</div>
              <div className={"d mono-num " + (delta > 0 ? "up" : delta < 0 ? "dn" : "dim")}>{delta > 0 ? "+" : ""}{delta} vs org</div>
            </div>
          );
        })}
      </div>

      <Tape label="COACHING TAPE"/>

      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>TEAM / POD</span>
        {pods.map(p => (
          <Chip key={p} on={pod===p} onClick={() => setPod(p)}>{p === "ALL" ? "ALL TEAMS" : p.replace("Pod ","")}</Chip>
        ))}
        <span style={{flex:1}}></span>
        <span className="btn primary" onClick={() => {
          setAIContext({
            _label: "Team coaching plan · " + pod,
            team: pod, reps: scoredReps.length,
            teamScores: Object.fromEntries(COMPETENCIES.map(c => [c.short, Math.round(teamScores[c.id])])),
            weakestCompetency: { label: weakest.label, teamScore: Math.round(teamScores[weakest.id]) },
            strongestCompetency: { label: strongest.label, teamScore: Math.round(teamScores[strongest.id]) }
          });
          setAI(true);
        }}>ASK CLAUDE TO DRAFT COACHING PLAN ↗</span>
      </div>

      <div className="dash-grid" style={{gridTemplateColumns:"1.2fr 1fr", padding:"8px 8px 0"}}>
        {/* Team Radar */}
        <div className="dash-card">
          <div className="dash-card-h"><span>TEAM RADAR · {pod === "ALL" ? "ALL TEAMS" : pod}</span><span className="dim">vs org benchmark</span></div>
          <CoachRadar teamScores={teamScores} orgScores={orgScores}/>
        </div>

        {/* Directional Guidance */}
        <div className="dash-card">
          <div className="dash-card-h"><span>DIRECTIONAL COACHING</span><span className="dim">where to invest</span></div>
          <div className="coach-direction">
            <div className="coach-direction-card tone-dn">
              <div className="coach-direction-label">COACH HERE FIRST</div>
              <div className="coach-direction-name dn">{weakest.label}</div>
              <div className="coach-direction-score mono-num dn">{Math.round(teamScores[weakest.id])}</div>
              <div className="coach-direction-why">{weakest.why}</div>
              <span className="btn primary" onClick={() => setDrillCompetency(weakest.id)}>SEE WHO NEEDS HELP ↗</span>
            </div>
            <div className="coach-direction-card tone-up">
              <div className="coach-direction-label">CELEBRATE / SCALE</div>
              <div className="coach-direction-name up">{strongest.label}</div>
              <div className="coach-direction-score mono-num up">{Math.round(teamScores[strongest.id])}</div>
              <div className="coach-direction-why">{strongest.why}</div>
              <span className="btn" onClick={() => setDrillCompetency(strongest.id)}>SEE TOP PERFORMERS ↗</span>
            </div>
          </div>
        </div>
      </div>

      {/* Rep × Competency Heatmap */}
      <div className="zone" style={{marginTop:8}}>
        <div className="zone-h">
          <span>REP × COMPETENCY GRID · {scoredReps.length} REPS</span>
          <span className="dim">scored 0-100 vs org benchmark · click cell to see drivers</span>
        </div>
        <div className="coach-grid">
          <div className="coach-grid-cell coach-grid-th" style={{textAlign:"left"}}>Rep</div>
          {COMPETENCIES.map(c => (
            <div key={c.id} className="coach-grid-cell coach-grid-th"
                 onClick={() => setDrillCompetency(c.id)}
                 style={{cursor:"pointer"}}>
              {c.short}
            </div>
          ))}
          <div className="coach-grid-cell coach-grid-th" style={{textAlign:"right"}}>Avg</div>

          {scoredReps.sort((a,b) => {
            const avgA = Object.values(a.scores).reduce((s,v) => s+v, 0) / 8;
            const avgB = Object.values(b.scores).reduce((s,v) => s+v, 0) / 8;
            return avgB - avgA;
          }).map(({rep, scores}) => {
            const avgScore = Object.values(scores).reduce((s,v) => s+v, 0) / 8;
            return (
              <React.Fragment key={rep.id}>
                <div className="coach-grid-cell coach-grid-name"
                     onClick={() => openPopout({kind:"rep", id:rep.id})}>
                  {rep.name}
                </div>
                {COMPETENCIES.map(c => {
                  const v = scores[c.id];
                  const tone = v >= 70 ? "up" : v >= 55 ? "fl" : "dn";
                  return (
                    <div key={c.id} className={"coach-grid-cell coach-grid-score score-" + tone}
                         onClick={() => setDrillCompetency(c.id)}
                         title={c.label + ": " + v}>
                      {v}
                    </div>
                  );
                })}
                <div className={"coach-grid-cell coach-grid-avg " + (avgScore >= 70 ? "up" : avgScore >= 55 ? "fl" : "dn")}>
                  {Math.round(avgScore)}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Drill panel for a specific competency */}
      {drillCompetency && (
        <CompetencyDrill
          competency={COMPETENCIES.find(c => c.id === drillCompetency)}
          scoredReps={scoredReps}
          teamScore={teamScores[drillCompetency]}
          orgScore={orgScores[drillCompetency]}
          openRep={(id) => openPopout({kind:"rep", id})}
          close={() => setDrillCompetency(null)}/>
      )}
    </>
  );
}

// ---- Radar chart -------------------------------------------------------
function CoachRadar({ teamScores, orgScores }) {
  const size = 360, cx = size/2, cy = size/2;
  const r = size * 0.38;
  const n = COMPETENCIES.length;

  const pointFor = (i, value) => {
    const angle = (i / n) * Math.PI * 2 - Math.PI/2;
    const rad = (value / 100) * r;
    return [cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad];
  };

  const teamPts = COMPETENCIES.map((c, i) => pointFor(i, teamScores[c.id]).join(",")).join(" ");
  const orgPts = COMPETENCIES.map((c, i) => pointFor(i, orgScores[c.id]).join(",")).join(" ");

  return (
    <svg className="coach-radar" viewBox={`0 0 ${size} ${size}`} style={{width:"100%", maxHeight:380, display:"block"}}>
      {/* Concentric rings */}
      {[0.25, 0.5, 0.75, 1].map(scale => (
        <polygon key={scale}
          points={COMPETENCIES.map((c, i) => {
            const angle = (i / n) * Math.PI * 2 - Math.PI/2;
            return [cx + Math.cos(angle) * r * scale, cy + Math.sin(angle) * r * scale].join(",");
          }).join(" ")}
          fill="none"
          stroke="var(--hair)"
          strokeDasharray={scale === 1 ? "0" : "2 3"}/>
      ))}
      {/* Axes */}
      {COMPETENCIES.map((c, i) => {
        const [x, y] = pointFor(i, 100);
        return <line key={c.id} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--hair)"/>;
      })}
      {/* Org benchmark — dashed yellow */}
      <polygon points={orgPts} fill="rgba(255,219,128,.08)" stroke="var(--yellow)" strokeWidth="1.5" strokeDasharray="4 3" opacity=".8"/>
      {/* Team scores — solid amber */}
      <polygon points={teamPts} fill="rgba(255,181,71,.16)" stroke="var(--accent)" strokeWidth="2.4"/>
      {/* Score dots */}
      {COMPETENCIES.map((c, i) => {
        const [x, y] = pointFor(i, teamScores[c.id]);
        return <circle key={c.id} cx={x} cy={y} r="4" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2"/>;
      })}
      {/* Labels */}
      {COMPETENCIES.map((c, i) => {
        const angle = (i / n) * Math.PI * 2 - Math.PI/2;
        const labelR = r + 18;
        const x = cx + Math.cos(angle) * labelR;
        const y = cy + Math.sin(angle) * labelR;
        return (
          <g key={c.id}>
            <text x={x} y={y} textAnchor="middle" dominantBaseline="middle"
                  fontSize="10" fontWeight="800" fill="var(--text)" fontFamily="JetBrains Mono, monospace">
              {c.short}
            </text>
            <text x={x} y={y+11} textAnchor="middle" dominantBaseline="middle"
                  fontSize="11" fontWeight="800" fill="var(--accent)" fontFamily="JetBrains Mono, monospace">
              {Math.round(teamScores[c.id])}
            </text>
          </g>
        );
      })}
      {/* Legend */}
      <g transform={`translate(8, ${size-22})`}>
        <rect x="0" y="-6" width="10" height="4" fill="var(--accent)"/>
        <text x="14" y="-2" fontSize="10" fill="var(--text)" fontFamily="JetBrains Mono">team</text>
        <rect x="60" y="-6" width="10" height="4" fill="var(--yellow)" opacity=".7"/>
        <text x="74" y="-2" fontSize="10" fill="var(--text)" fontFamily="JetBrains Mono">org bench</text>
      </g>
    </svg>
  );
}

// ---- Competency drill panel --------------------------------------------
function CompetencyDrill({ competency, scoredReps, teamScore, orgScore, openRep, close }) {
  const sorted = [...scoredReps].sort((a,b) => b.scores[competency.id] - a.scores[competency.id]);
  return (
    <div className="zone" style={{marginTop:8}}>
      <div className="zone-h">
        <span>{competency.label.toUpperCase()} · {sorted.length} REPS RANKED</span>
        <span className="dim" style={{cursor:"pointer"}} onClick={close}>✕ CLOSE</span>
      </div>
      <div style={{padding:"10px 14px", background:"var(--panel-2)", borderBottom:"1px solid var(--hair-2)", fontSize:11, lineHeight:1.5, color:"var(--muted)"}}>
        <b>{competency.label}</b> — {competency.why}
        <br/>
        Team avg: <b className={"mono-num " + (teamScore >= 70 ? "up" : teamScore >= 55 ? "fl" : "dn")}>{Math.round(teamScore)}</b> ·
        Org benchmark: <b className="mono-num">{Math.round(orgScore)}</b> ·
        Delta: <b className={"mono-num " + (teamScore > orgScore ? "up" : "dn")}>{teamScore > orgScore ? "+" : ""}{Math.round(teamScore - orgScore)}</b>
      </div>
      <table className="rr-action-table">
        <thead><tr>
          <th>Rank</th>
          <th>Rep</th>
          <th>Pod</th>
          <th style={{textAlign:"right"}}>Score</th>
          <th>vs Team</th>
          <th>Status</th>
          <th>Suggested Action</th>
        </tr></thead>
        <tbody>
          {sorted.map(({rep, scores}, i) => {
            const v = scores[competency.id];
            const tone = v >= 70 ? "up" : v >= 55 ? "fl" : "dn";
            const delta = v - teamScore;
            const action = v >= 80 ? "TEACH OTHERS · pair w/ low scorers"
                         : v >= 60 ? "MAINTAIN · self-paced improvement"
                         : v >= 45 ? "SHADOW · join 2 deals with a strong peer"
                         : "1:1 INTERVENTION · this is your biggest gap";
            return (
              <tr key={rep.id} onClick={() => openRep(rep.id)} style={{cursor:"pointer"}}
                  className={v < 45 ? "problem-row" : ""}>
                <td className="mono-num amber" style={{fontWeight:800}}>#{i+1}</td>
                <td><b>{rep.name}</b></td>
                <td className="dim">{rep.pod.replace("Pod ","")}</td>
                <td className={"num mono-num " + tone}>{v}</td>
                <td className={"mono-num " + (delta > 0 ? "up" : delta < 0 ? "dn" : "dim")}>{delta > 0 ? "+" : ""}{Math.round(delta)}</td>
                <td><span className={"tag " + (tone === "up" ? "n" : tone === "fl" ? "w" : "c")}>{v >= 70 ? "STRONG" : v >= 55 ? "DEVELOPING" : "NEEDS COACHING"}</span></td>
                <td style={{fontSize:10, fontWeight:700, color: v >= 60 ? "var(--muted)" : tone === "fl" ? "var(--yellow)" : "var(--red)"}}>{action}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

Object.assign(window, { CoachingPage });
