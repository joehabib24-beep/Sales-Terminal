/* =========================================================================
   TEAM INSIGHTS — priorities, health snapshot, actionable takeaways
   Balances scan-friendly UI with rich context behind each action.
   ========================================================================= */

function buildTeamHealthLine(pz, cfg) {
  if (!pz) return "";
  const parts = [];
  if (pz.stalled > 0) parts.push(pz.stalled + " stalled deal" + (pz.stalled !== 1 ? "s" : ""));
  if (pz.coldReps > 0) parts.push(pz.coldReps + " cold rep" + (pz.coldReps !== 1 ? "s" : ""));
  if (pz.churnRisk > 0) parts.push(pz.churnRisk + " renewal" + (pz.churnRisk !== 1 ? "s" : "") + " at risk");
  if (!parts.length) return "Team signals look healthy — protect commit deals closing this week.";
  const riskMin = cfg && cfg.dealRisk ? cfg.dealRisk.problemMin : 70;
  return parts.join(" · ") + ". Thresholds from scoring engine (risk ≥" + riskMin + ").";
}

function buildTeamPriorities(scope) {
  if (!window.RD) return [];
  const cfg = window.getScoringConfig ? window.getScoringConfig() : {};
  const dr = cfg.dealRisk || { problemMin: 70, alertCritMin: 85 };
  const thin = (cfg.dealAI && cfg.dealAI.thinThreadMax) || 3;
  const deals = window.visibleDeals ? window.visibleDeals(scope) : window.RD.DEALS;
  const reps = window.visibleReps ? window.visibleReps(scope) : window.RD.REPS;
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const out = [];

  open
    .filter(d => d.riskScore >= dr.alertCritMin)
    .sort((a, b) => b.riskScore - a.riskScore || b.amount - a.amount)
    .slice(0, 2)
    .forEach(d => {
      out.push({
        pri: "P0",
        tone: "dn",
        title: d.account,
        insight: "Critical risk " + d.riskScore + " · " + window.RD.fmtMoney(d.amount) + " · " + d.stage,
        action: "De-risk today",
        kind: "deal",
        id: d.id,
      });
    });

  open
    .filter(d => window.isStalledDeal && window.isStalledDeal(d) && d.riskScore < dr.alertCritMin)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2)
    .forEach(d => {
      out.push({
        pri: "P1",
        tone: "fl",
        title: d.account,
        insight: "Stalled · " + d.lastActivity + "d quiet · " + d.forecast,
        action: "View plays",
        kind: "deal",
        id: d.id,
      });
    });

  const coldMax = cfg.problemZones && cfg.problemZones.coldRepAttainmentMax > 1
    ? cfg.problemZones.coldRepAttainmentMax / 100
    : (cfg.problemZones && cfg.problemZones.coldRepAttainmentMax) || 0.55;
  reps
    .filter(r => r.ramped && r.attainmentQ < coldMax)
    .sort((a, b) => a.attainmentQ - b.attainmentQ)
    .slice(0, 2)
    .forEach(r => {
      out.push({
        pri: "P1",
        tone: "fl",
        title: r.name,
        insight: "Attainment " + Math.round(r.attainmentQ * 100) + "% · coverage " + r.pipelineCoverage + "×",
        action: "Coach rep",
        kind: "rep",
        id: r.id,
      });
    });

  open
    .filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && d.multiThread < thin)
    .sort((a, b) => a.closeOffset - b.closeOffset || b.amount - a.amount)
    .slice(0, 2)
    .forEach(d => {
      out.push({
        pri: "P2",
        tone: "fl",
        title: d.account,
        insight: "Closes in " + d.closeOffset + "d · only " + d.multiThread + " threads",
        action: "Multi-thread",
        kind: "deal",
        id: d.id,
      });
    });

  if (window.RD.RENEWALS && cfg.renewal) {
    window.RD.RENEWALS
      .filter(r => r.churnSig >= cfg.renewal.riskMin && r.status !== "Closed")
      .sort((a, b) => b.churnSig - a.churnSig)
      .slice(0, 1)
      .forEach(r => {
        out.push({
          pri: "P2",
          tone: "dn",
          title: r.account,
          insight: "Churn signal " + r.churnSig + " · " + (r.flags[0] || "review health"),
          action: "Renewal plan",
          kind: "renewal",
          id: r.id,
        });
      });
  }

  const weakest = open
    .map(d => ({
      d,
      ai: window.buildDealAIScore
        ? window.buildDealAIScore(d, window.RD.findAccount(d.accountId), cfg)
        : { composite: 50 },
    }))
    .sort((a, b) => a.ai.composite - b.ai.composite)[0];
  if (weakest && !out.some(p => p.kind === "deal" && p.id === weakest.d.id)) {
    const play = window.generateDealPlaybook
      ? window.generateDealPlaybook(weakest.d, window.RD.findAccount(weakest.d.accountId))
      : [];
    out.push({
      pri: "P3",
      tone: "fl",
      title: weakest.d.account,
      insight: "Lowest AI score " + weakest.ai.composite + (play[0] ? " · " + play[0].title : ""),
      action: "Open deal",
      kind: "deal",
      id: weakest.d.id,
    });
  }

  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  return out.sort((a, b) => order[a.pri] - order[b.pri]).slice(0, 5);
}

function enrichAlertMeta(a, cfg) {
  cfg = cfg || (window.getScoringConfig ? window.getScoringConfig() : {});
  const dr = cfg.dealRisk || {};
  const meta = { insight: "", actionLabel: "INVESTIGATE" };

  switch (a.ruleId) {
    case "deal-stalled":
      meta.insight = "Risk " + (a.text.match(/risk (\d+)/) || [,"?"])[1] + "+ — activity or stage may be stale vs forecast.";
      meta.actionLabel = "VIEW PLAYS";
      break;
    case "deal-crit-risk":
      meta.insight = "Above critical threshold (" + (dr.alertCritMin || 85) + ") — escalate or downgrade forecast this week.";
      meta.actionLabel = "DE-RISK";
      break;
    case "deal-closing":
      meta.insight = "Close date within 7 days — confirm mutual plan and procurement path.";
      meta.actionLabel = "CLOSE PLAN";
      break;
    case "deal-single-thread":
      meta.insight = "High-value deal with thin contact map — add EB and legal before late stage.";
      meta.actionLabel = "MULTI-THREAD";
      break;
    case "rnw-at-risk":
      meta.insight = "Renewal health below bar — align CS + AE on save plan before QBR.";
      meta.actionLabel = "SAVE PLAN";
      break;
    case "rep-cold":
      meta.insight = "Rep below attainment floor — coaching or pipeline build needed to hit quota.";
      meta.actionLabel = "COACH";
      break;
    case "cam-low-roi":
      meta.insight = "Spend outpacing influenced pipeline — pause or retarget before next dollar.";
      meta.actionLabel = "REVIEW CAM";
      break;
    case "deal-won":
      meta.insight = "Celebrate and document what worked — feeds competency coaching.";
      meta.actionLabel = "VIEW WIN";
      break;
    default:
      if (a.sev === "CRIT") meta.actionLabel = "ACT NOW";
      else if (a.sev === "WARN") meta.actionLabel = "REVIEW";
      else meta.actionLabel = "OPEN";
  }
  return meta;
}

function priorityClick(p, openPopout, setRoute) {
  if (p.kind === "deal") openPopout({ kind: "deal", id: p.id });
  else if (p.kind === "rep") openPopout({ kind: "rep", id: p.id });
  else if (p.kind === "renewal") openPopout({ kind: "renewal", id: p.id });
  else if (p.kind === "zone") setRoute(p.route || "deals");
}

function TeamPulse() {
  const { openPopout, setRoute, scope } = window.useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem("rcr_brief_dismiss") === "1"; } catch (e) { return false; }
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    window.addEventListener("rcr-scoring-change", bump);
    window.addEventListener("rcr-alerts-refresh", bump);
    return () => {
      window.removeEventListener("rcr-scoring-change", bump);
      window.removeEventListener("rcr-alerts-refresh", bump);
    };
  }, []);

  const pulse = useMemo(() => {
    if (!window.RD) return null;
    const pz = window.RD.problemZones || {};
    const cfg = window.getScoringConfig ? window.getScoringConfig() : null;
    const closing = window.RD.DEALS.filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && !d.stage.startsWith("Closed"));
    const commits = window.RD.DEALS.filter(d => d.forecast === "Commit" && !d.stage.startsWith("Closed"));
    const commitAmt = commits.reduce((s, d) => s + d.amount, 0);
    const atRisk = window.RD.DEALS.filter(d => window.isStalledDeal && window.isStalledDeal(d)).length;
    const priorities = buildTeamPriorities(scope).filter((p) => {
      try { return localStorage.getItem("rcr_pulse_done_" + p.kind + "_" + p.id) !== "1"; } catch (e) { return true; }
    });
    const health = buildTeamHealthLine(pz, cfg);
    const critAlerts = (window.RD.ALERTS || []).filter(a => a.sev === "CRIT").length;
    return { pz, closing, commitAmt, atRisk, cold: pz.coldReps || 0, priorities, health, critAlerts };
  }, [tick, scope]);

  if (dismissed || !pulse) return null;

  const dismiss = () => {
    setDismissed(true);
    try { sessionStorage.setItem("rcr_brief_dismiss", "1"); } catch (e) {}
  };

  return (
    <div className={"team-pulse" + (collapsed ? " collapsed" : "")}>
      <div className="team-pulse-h">
        <span className="team-pulse-title" onClick={() => setCollapsed(c => !c)}>
          TEAM PULSE · {pulse.priorities.length} action{pulse.priorities.length !== 1 ? "s" : ""}
          {pulse.critAlerts > 0 && <span className="team-pulse-crit">{pulse.critAlerts} critical</span>}
        </span>
        <span className="team-pulse-hint dim">Ranked by scoring · click any row to act</span>
        <span className="x" onClick={dismiss} title="Hide until tomorrow">✕</span>
      </div>

      {!collapsed && (
        <>
          <div className="team-pulse-metrics">
            <button type="button" className="team-metric" onClick={() => setRoute("forecast")}>
              <span className="k">Commit</span>
              <span className="v">{window.RD.fmtMoneyShort(pulse.commitAmt)}</span>
            </button>
            <button type="button" className="team-metric" onClick={() => openPopout({ kind: "drill", preset: "closingThisWeek" })}>
              <span className="k">Closing 7d</span>
              <span className="v fl">{pulse.closing.length}</span>
            </button>
            <button type="button" className="team-metric warn" onClick={() => openPopout({ kind: "problem", zone: "stalled" })}>
              <span className="k">Stalled</span>
              <span className="v dn">{pulse.atRisk}</span>
            </button>
            <button type="button" className="team-metric warn" onClick={() => openPopout({ kind: "problem", zone: "coldReps" })}>
              <span className="k">Cold reps</span>
              <span className="v dn">{pulse.cold}</span>
            </button>
          </div>

          <p className="team-pulse-health">{pulse.health}</p>

          {pulse.priorities.length > 0 && (
            <div className="team-priority-list">
              <div className="team-priority-h">Do these first</div>
              {pulse.priorities.map((p, i) => (
                <div key={p.kind + "-" + p.id + "-" + i} className={"team-priority-row tone-" + p.tone}>
                  <button
                    type="button"
                    className="team-priority-main"
                    onClick={() => priorityClick(p, openPopout, setRoute)}
                  >
                    <span className="team-pri">{p.pri}</span>
                    <span className="team-priority-body">
                      <span className="team-priority-title">{p.title}</span>
                      <span className="team-priority-insight">{p.insight}</span>
                    </span>
                  </button>
                  <div className="team-priority-actions">
                    <button type="button" className="team-priority-act primary" onClick={() => priorityClick(p, openPopout, setRoute)}>
                      Act
                    </button>
                    <button
                      type="button"
                      className="team-priority-act"
                      onClick={() => {
                        try { localStorage.setItem("rcr_pulse_done_" + p.kind + "_" + p.id, "1"); } catch (e) {}
                        setTick((t) => t + 1);
                      }}
                      title="Dismiss for now"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

Object.assign(window, {
  buildTeamPriorities,
  buildTeamHealthLine,
  enrichAlertMeta,
  priorityClick,
  TeamPulse,
  ManagerBriefing: TeamPulse,
});
