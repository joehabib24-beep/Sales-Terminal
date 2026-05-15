/* =========================================================================
   COMPETENCY SCORES — shared rep coaching model (used in Coaching + Rep popout)
   ========================================================================= */

const REP_COMPETENCIES = [
  { id: "discovery", label: "Discovery", short: "DISC" },
  { id: "multithread", label: "Multi-Threading", short: "MT" },
  { id: "negotiation", label: "Negotiation", short: "NEG" },
  { id: "forecast", label: "Forecast Hygiene", short: "FCST" },
  { id: "competitive", label: "Competitive Play", short: "COMP" },
  { id: "activity", label: "Activity Cadence", short: "ACT" },
  { id: "pipegen", label: "Pipeline Gen", short: "PIPE" },
  { id: "expansion", label: "Customer Expansion", short: "EXP" },
];

function computeRepCompetencyScores(rep) {
  if (window.computeRepCompetencyScoresWithConfig) {
    return window.computeRepCompetencyScoresWithConfig(rep);
  }
  return {};
}

function orgCompetencyBenchmark() {
  const team = window.RD.REPS;
  const keys = REP_COMPETENCIES.map(c => c.id);
  const out = {};
  keys.forEach(k => {
    out[k] = team.reduce((s, r) => s + computeRepCompetencyScores(r)[k], 0) / team.length;
  });
  return out;
}

function RepCompetencyPanel({ rep }) {
  const scores = computeRepCompetencyScores(rep);
  const bench = orgCompetencyBenchmark();
  const avg = Math.round(
    REP_COMPETENCIES.reduce((s, c) => s + scores[c.id], 0) / REP_COMPETENCIES.length
  );
  const tone = avg >= 70 ? "up" : avg >= 55 ? "fl" : "dn";

  return (
    <div className="deal-card" style={{ margin: 0, borderTop: "1px solid var(--hair-2)" }}>
      <div className="deal-card-h">
        <span>COMPETENCY SCORES</span>
        <span className={"mono-num " + tone}>avg {avg}</span>
      </div>
      <div className="deal-card-b rep-comp-grid">
        {REP_COMPETENCIES.map(c => {
          const v = scores[c.id];
          const b = bench[c.id];
          const t = v >= 70 ? "up" : v >= 55 ? "fl" : "dn";
          const delta = v - b;
          return (
            <div key={c.id} className="rep-comp-cell" title={c.label + " · team avg " + Math.round(b)}>
              <span className="rep-comp-short">{c.short}</span>
              <span className={"rep-comp-score " + t}>{v}</span>
              <span className={"rep-comp-delta " + (delta >= 0 ? "up" : "dn")}>
                {delta >= 0 ? "+" : ""}{Math.round(delta)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

Object.assign(window, {
  REP_COMPETENCIES,
  computeRepCompetencyScores,
  orgCompetencyBenchmark,
  RepCompetencyPanel,
});
