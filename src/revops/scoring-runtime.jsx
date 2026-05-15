/* =========================================================================
   SCORING RUNTIME — dynamic alerts, audit log, packs, playbooks, percentiles
   ========================================================================= */

const SCORE_AUDIT_KEY = "rcr_score_audit";
const SCORE_SNAPSHOT_KEY = "rcr_score_snapshots";
const ALERT_RULES_KEY = "rcr_alert_rules";

const DEFAULT_ALERT_RULES = [
  { id: "deal-stalled", label: "Stalled deal", enabled: true, type: "DEAL", sev: "WARN", source: "stalled" },
  { id: "deal-crit-risk", label: "Critical risk", enabled: true, type: "DEAL", sev: "CRIT", source: "critRisk" },
  { id: "deal-closing", label: "Closing within 7d", enabled: true, type: "DEAL", sev: "INFO", source: "closingSoon" },
  { id: "deal-single-thread", label: "Single-threaded whale", enabled: true, type: "DEAL", sev: "WARN", source: "thinThread" },
  { id: "rnw-at-risk", label: "Renewal at risk", enabled: true, type: "RNW", sev: "CRIT", source: "churnRisk" },
  { id: "rep-cold", label: "Cold rep", enabled: true, type: "REP", sev: "WARN", source: "coldRep" },
  { id: "cam-low-roi", label: "Low-ROI campaign", enabled: true, type: "CAM", sev: "WARN", source: "lowRoi" },
  { id: "deal-won", label: "Closed won", enabled: true, type: "WON", sev: "INFO", source: "won" },
];

function loadAlertRules() {
  try {
    const raw = localStorage.getItem(ALERT_RULES_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      return DEFAULT_ALERT_RULES.map(d => ({ ...d, ...(saved.find(s => s.id === d.id) || {}) }));
    }
  } catch (e) {}
  return DEFAULT_ALERT_RULES.map(r => ({ ...r }));
}

function saveAlertRules(rules) {
  try { localStorage.setItem(ALERT_RULES_KEY, JSON.stringify(rules)); } catch (e) {}
}

function getScoreAuditLog() {
  try {
    const raw = localStorage.getItem(SCORE_AUDIT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return [];
}

function appendScoreAudit(entry) {
  const log = getScoreAuditLog();
  log.unshift({ id: "aud-" + Date.now(), ts: new Date().toISOString(), ...entry });
  try { localStorage.setItem(SCORE_AUDIT_KEY, JSON.stringify(log.slice(0, 80))); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("rcr-score-audit", { detail: entry })); } catch (e) {}
}

function loadScoreSnapshot() {
  try {
    const raw = localStorage.getItem(SCORE_SNAPSHOT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

function saveScoreSnapshot(snap) {
  try { localStorage.setItem(SCORE_SNAPSHOT_KEY, JSON.stringify(snap)); } catch (e) {}
}

function captureEntityScores(cfg) {
  if (!window.RD) return { deals: [], reps: [] };
  cfg = cfg || (window.getScoringConfig ? window.getScoringConfig() : null);
  const deals = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed")).map(d => {
    const acct = window.RD.findAccount(d.accountId);
    const ai = window.buildDealAIScore ? window.buildDealAIScore(d, acct, cfg) : { composite: 0 };
    return { id: d.id, label: d.account, ai: ai.composite, risk: d.riskScore };
  });
  const reps = window.RD.REPS.map(r => ({
    id: r.id,
    label: r.name,
    att: Math.round(r.attainmentQ * 100),
    scores: window.computeRepCompetencyScoresWithConfig ? window.computeRepCompetencyScoresWithConfig(r, cfg) : {},
  }));
  return { deals, reps, capturedAt: Date.now() };
}

function diffSnapshots(prev, next) {
  if (!prev || !next) return [];
  const out = [];
  const pmap = {};
  (prev.deals || []).forEach(d => { pmap[d.id] = d; });
  (next.deals || []).forEach(d => {
    const p = pmap[d.id];
    if (!p) return;
    if (p.ai !== d.ai || p.risk !== d.risk) {
      out.push({
        entity: "deal",
        id: d.id,
        label: d.label,
        changes: [
          p.ai !== d.ai ? { field: "AI score", from: p.ai, to: d.ai, delta: d.ai - p.ai } : null,
          p.risk !== d.risk ? { field: "Risk", from: p.risk, to: d.risk, delta: d.risk - p.risk } : null,
        ].filter(Boolean),
      });
    }
  });
  return out.slice(0, 24);
}

function exportScoringPack(cfg, meta) {
  cfg = cfg || window.getScoringConfig();
  const rules = loadAlertRules();
  return JSON.stringify({
    packVersion: 2,
    exportedAt: new Date().toISOString(),
    name: (meta && meta.name) || "RevOps scoring pack",
    config: cfg,
    alertRules: rules,
  }, null, 2);
}

function importScoringPack(text) {
  const data = JSON.parse(text);
  if (!data || !data.config) throw new Error("Invalid pack: missing config");
  if (window.publishScoringConfig) window.publishScoringConfig(data.config);
  if (data.alertRules) saveAlertRules(data.alertRules);
  appendScoreAudit({ type: "pack_import", summary: "Imported scoring pack · " + (data.name || "unnamed") });
  return data;
}

function intBetween(a, b) {
  return Math.floor(a + Math.random() * (b - a + 1));
}

function rebuildAlertsFromScoring(cfg) {
  if (!window.RD) return [];
  cfg = cfg || (window.getScoringConfig ? window.getScoringConfig() : null);
  const rules = loadAlertRules().filter(r => r.enabled !== false);
  const dr = cfg.dealRisk;
  const pz = cfg.problemZones;
  const coldMax = cfg.problemZones.coldRepAttainmentMax > 1
    ? cfg.problemZones.coldRepAttainmentMax / 100
    : cfg.problemZones.coldRepAttainmentMax;
  const thin = cfg.dealAI.thinThreadMax || 3;
  const ALERTS = [];
  let idx = 0;
  const push = (a) => ALERTS.push({ ...a, id: "ALT-" + (idx++) });

  if (rules.find(r => r.source === "stalled")) {
    window.RD.DEALS.filter(d => d.riskScore >= dr.problemMin && !d.stage.startsWith("Closed"))
      .slice(0, 14)
      .forEach(d => {
        push({
          sev: d.riskScore >= dr.alertCritMin ? "CRIT" : "WARN",
          type: "DEAL",
          ts: intBetween(2, 220) + "m",
          text: d.account + " · stalled · risk " + d.riskScore + " · " + window.RD.fmtMoney(d.amount),
          targetType: "deal",
          targetId: d.id,
          ruleId: "deal-stalled",
        });
      });
  }

  if (rules.find(r => r.source === "critRisk")) {
    window.RD.DEALS.filter(d => d.riskScore >= dr.alertCritMin && !d.stage.startsWith("Closed"))
      .slice(0, 6)
      .forEach(d => {
        if (ALERTS.some(a => a.targetId === d.id && a.type === "DEAL")) return;
        push({
          sev: "CRIT",
          type: "DEAL",
          ts: intBetween(2, 90) + "m",
          text: "CRITICAL · " + d.account + " · risk " + d.riskScore,
          targetType: "deal",
          targetId: d.id,
          ruleId: "deal-crit-risk",
        });
      });
  }

  if (rules.find(r => r.source === "closingSoon")) {
    window.RD.DEALS.filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && !d.stage.startsWith("Closed"))
      .slice(0, 8)
      .forEach(d => {
        push({
          sev: "INFO",
          type: "DEAL",
          ts: intBetween(5, 120) + "m",
          text: d.account + " · closes in " + d.closeOffset + "d · " + d.stage,
          targetType: "deal",
          targetId: d.id,
          ruleId: "deal-closing",
        });
      });
  }

  if (rules.find(r => r.source === "thinThread")) {
    window.RD.DEALS.filter(d => d.multiThread < thin && d.amount >= 250000 && !d.stage.startsWith("Closed"))
      .slice(0, 6)
      .forEach(d => {
        push({
          sev: "WARN",
          type: "DEAL",
          ts: intBetween(20, 400) + "m",
          text: d.account + " · " + d.multiThread + " threads · " + window.RD.fmtMoney(d.amount),
          targetType: "deal",
          targetId: d.id,
          ruleId: "deal-single-thread",
        });
      });
  }

  if (rules.find(r => r.source === "churnRisk")) {
    window.RD.RENEWALS.filter(r => r.churnSig >= cfg.renewal.riskMin && r.status !== "Closed")
      .slice(0, 10)
      .forEach(r => {
        push({
          sev: r.churnSig >= cfg.renewal.critMin ? "CRIT" : "WARN",
          type: "RNW",
          ts: intBetween(10, 600) + "m",
          text: r.account + " · churn " + r.churnSig + " · " + (r.flags[0] || ""),
          targetType: "renewal",
          targetId: r.id,
          ruleId: "rnw-at-risk",
        });
      });
  }

  if (rules.find(r => r.source === "coldRep")) {
    window.RD.REPS.filter(r => r.ramped && r.attainmentQ < coldMax)
      .slice(0, 8)
      .forEach(r => {
        push({
          sev: "WARN",
          type: "REP",
          ts: intBetween(60, 800) + "m",
          text: r.name + " · att " + Math.round(r.attainmentQ * 100) + "% · cov " + r.pipelineCoverage + "×",
          targetType: "rep",
          targetId: r.id,
          ruleId: "rep-cold",
        });
      });
  }

  if (rules.find(r => r.source === "lowRoi")) {
    window.RD.CAMPAIGNS.filter(c => c.pipelineRatio < pz.lowCampaignPipeRatioMax && c.status === "Active")
      .slice(0, 5)
      .forEach(c => {
        push({
          sev: "WARN",
          type: "CAM",
          ts: intBetween(100, 900) + "m",
          text: c.name + " · " + c.pipelineRatio + "× pipe · " + window.RD.fmtMoney(c.spend),
          targetType: "campaign",
          targetId: c.id,
          ruleId: "cam-low-roi",
        });
      });
  }

  if (rules.find(r => r.source === "won")) {
    window.RD.DEALS.filter(d => d.stage === "Closed Won").slice(0, 6).forEach(d => {
      push({
        sev: "INFO",
        type: "WON",
        ts: intBetween(120, 2400) + "m",
        text: d.account + " · " + window.RD.fmtMoney(d.amount) + " · " + d.owner,
        targetType: "deal",
        targetId: d.id,
        ruleId: "deal-won",
      });
    });
  }

  const sevRank = { CRIT: 0, WARN: 1, INFO: 2 };
  const enriched = ALERTS.map(a => {
    const meta = window.enrichAlertMeta ? window.enrichAlertMeta(a, cfg) : {};
    return { ...a, ...meta };
  });
  enriched.sort((a, b) => {
    const sr = (sevRank[a.sev] || 9) - (sevRank[b.sev] || 9);
    if (sr !== 0) return sr;
    return parseInt(a.ts) - parseInt(b.ts);
  });
  window.RD.ALERTS = enriched;
  try { window.dispatchEvent(new CustomEvent("rcr-alerts-refresh")); } catch (e) {}
  return enriched;
}

function onScoringConfigApplied(prevCfg, nextCfg) {
  const prevSnap = loadScoreSnapshot();
  const nextSnap = captureEntityScores(nextCfg);
  const diffs = diffSnapshots(prevSnap, nextSnap);
  const pzPrev = window.computeProblemZones ? window.computeProblemZones(prevCfg) : null;
  const pzNext = window.computeProblemZones ? window.computeProblemZones(nextCfg) : null;
  appendScoreAudit({
    type: "config_apply",
    summary: diffs.length
      ? "Scoring rules applied · " + diffs.length + " deal scores shifted"
      : "Scoring rules applied",
    diffCount: diffs.length,
    diffs,
    problemZoneDelta: pzPrev && pzNext ? {
      stalled: pzNext.stalled - pzPrev.stalled,
      coldReps: pzNext.coldReps - pzPrev.coldReps,
      churnRisk: pzNext.churnRisk - pzPrev.churnRisk,
    } : null,
  });
  saveScoreSnapshot(nextSnap);
  rebuildAlertsFromScoring(nextCfg);
  if (diffs.length > 0 && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent("rcr-toast", {
      detail: { text: "Scoring updated · " + diffs.length + " deals rescored · alerts refreshed" },
    }));
  }
}

function orgPercentile(values, value) {
  if (!values.length) return 50;
  const below = values.filter(v => v < value).length;
  return Math.round((below / values.length) * 100);
}

function repPercentile(rep, field) {
  const vals = window.RD.REPS.map(r => r[field]).filter(v => typeof v === "number");
  return orgPercentile(vals, rep[field]);
}

function repCompetencyPercentile(rep, compId, cfg) {
  const all = window.RD.REPS.map(r => {
    const s = window.computeRepCompetencyScoresWithConfig(r, cfg);
    return s[compId] || 0;
  });
  const mine = window.computeRepCompetencyScoresWithConfig(rep, cfg)[compId] || 0;
  return orgPercentile(all, mine);
}

function generateDealPlaybook(deal, acct) {
  if (!deal || !window.buildDealAIScore) return [];
  const built = window.buildDealAIScore(deal, acct);
  const plays = [];
  const cfg = window.getScoringConfig();
  const weakest = [...built.factors].sort((a, b) => a.score - b.score)[0];
  const strongest = [...built.factors].sort((a, b) => b.score - a.score)[0];

  if (deal.riskScore >= cfg.dealRisk.problemMin) {
    plays.push({ pri: "P0", title: "De-risk this week", body: "Risk " + deal.riskScore + " — exec sync or downgrade forecast category.", tone: "dn" });
  }
  if (deal.multiThread < (cfg.dealAI.thinThreadMax || 3)) {
    plays.push({ pri: "P1", title: "Multi-thread", body: "Add economic buyer + legal/procurement. Currently " + deal.multiThread + " contacts.", tone: "fl" });
  }
  if (deal.lastActivity > 14) {
    plays.push({ pri: "P1", title: "Break silence", body: "No activity in " + deal.lastActivity + "d — schedule champion call.", tone: "fl" });
  }
  if (weakest) {
    plays.push({ pri: "P2", title: "Lift " + weakest.label.toLowerCase(), body: "Weakest factor (" + weakest.score + "). " + weakest.detail, tone: "fl" });
  }
  if (built.composite >= cfg.dealAI.tierLikelyMin) {
    plays.push({ pri: "P3", title: "Protect the path", body: strongest.label + " is strong (" + strongest.score + ") — document mutual close plan.", tone: "up" });
  }
  return plays.slice(0, 4);
}

function simulateConfigImpact(draftCfg) {
  const live = window.getScoringConfig();
  const before = window.computeProblemZones(live);
  const after = window.computeProblemZones(draftCfg);
  const riskMinB = live.dealRisk.problemMin;
  const riskMinA = draftCfg.dealRisk.problemMin;
  const dealsBefore = window.RD.DEALS.filter(d => d.riskScore >= riskMinB && !d.stage.startsWith("Closed")).length;
  const dealsAfter = window.RD.DEALS.filter(d => d.riskScore >= riskMinA && !d.stage.startsWith("Closed")).length;
  return { before, after, dealsBefore, dealsAfter, deltaStalled: after.stalled - before.stalled };
}

window.onScoringConfigApplied = onScoringConfigApplied;

Object.assign(window, {
  DEFAULT_ALERT_RULES,
  loadAlertRules,
  saveAlertRules,
  getScoreAuditLog,
  appendScoreAudit,
  exportScoringPack,
  importScoringPack,
  rebuildAlertsFromScoring,
  captureEntityScores,
  diffSnapshots,
  orgPercentile,
  repPercentile,
  repCompetencyPercentile,
  generateDealPlaybook,
  simulateConfigImpact,
  loadScoreSnapshot,
  saveScoreSnapshot,
});
