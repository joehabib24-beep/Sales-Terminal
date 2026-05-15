/* =========================================================================
   SCORING CONFIG — tunable thresholds & weights (Admin → Scoring settings)
   Persisted in localStorage · drives problem zones, deal AI score, coaching bands
   ========================================================================= */

const SCORING_STORAGE_KEY = "rcr_scoring_config";

const DEFAULT_SCORING_CONFIG = {
  version: 1,
  problemZones: {
    stalledRiskMin: 70,
    slippedUsesFlag: true,
    churnRiskMin: 65,
    coldRepAttainmentMax: 55,
    lowCampaignPipeRatioMax: 3,
  },
  dealRisk: {
    stageAgeMultiplier: 1.4,
    pointsPerRiskFactor: 18,
    lateStageCloseDays: 7,
    lateStageProposalBonus: 30,
    problemMin: 70,
    watchMin: 40,
    alertCritMin: 85,
    escalateMin: 80,
  },
  dealAI: {
    tierLikelyMin: 75,
    tierWatchMin: 50,
    compositeMin: 5,
    compositeMax: 95,
    thinThreadMax: 3,
    repAttainmentGoodPct: 55,
    factors: [
      { id: "repHistory", label: "REP HISTORY", weight: 0.18, enabled: true },
      { id: "vertical", label: "VERTICAL", weight: 0.14, enabled: true },
      { id: "icp", label: "ICP / SEGMENT", weight: 0.12, enabled: true },
      { id: "source", label: "SOURCE", weight: 0.10, enabled: true },
      { id: "engagement", label: "ENGAGEMENT", weight: 0.18, enabled: true },
      { id: "risk", label: "RISK SIGNAL", weight: 0.18, enabled: true, inverse: true },
      { id: "stage", label: "STAGE / PROB", weight: 0.10, enabled: true },
    ],
  },
  coaching: {
    scoreMin: 20,
    scoreMax: 95,
    goodMin: 70,
    watchMin: 55,
    multithreadMultiplier: 18,
    slippedPenalty: 8,
    pipeCoverageMultiplier: 12,
  },
  renewal: {
    riskMin: 65,
    watchMin: 30,
    critMin: 80,
  },
  warRoom: {
    riskOffset: 30,
    stageAgeMultiplier: 5,
    escalateRiskMin: 80,
  },
  gradeBands: [
    { id: "a", label: "A · Exceeds", min: 85, tone: "up" },
    { id: "b", label: "B · On track", min: 70, tone: "fl" },
    { id: "c", label: "C · Developing", min: 55, tone: "fl" },
    { id: "f", label: "F · At risk", min: 0, tone: "dn" },
  ],
  customMetrics: [
    {
      id: "deal-engagement-idx",
      name: "Deal engagement index",
      entity: "deal",
      enabled: true,
      description: "Multi-thread depth, meeting volume, and activity recency.",
      components: [
        { fieldId: "multiThread", weight: 0.35, mode: "ratio", cap: 7 },
        { fieldId: "meetings", weight: 0.35, mode: "ratio", cap: 18 },
        { fieldId: "lastActivity", weight: 0.30, mode: "inverse", cap: 30 },
      ],
    },
    {
      id: "rep-quota-health",
      name: "Quota health score",
      entity: "rep",
      enabled: true,
      description: "Attainment and pipeline coverage vs team.",
      components: [
        { fieldId: "attainmentQ", weight: 0.55, mode: "percent", cap: 1.2 },
        { fieldId: "pipelineCoverage", weight: 0.45, mode: "ratio", cap: 5 },
      ],
    },
  ],
  scorecards: [
    { id: "deal-quality", name: "Deal quality scorecard", entity: "deal", enabled: true, metricIds: ["deal-engagement-idx"] },
    { id: "rep-readiness", name: "Rep readiness scorecard", entity: "rep", enabled: true, metricIds: ["rep-quota-health"] },
  ],
};

const MEASURABLE_CATALOG = [
  {
    entity: "deal",
    label: "Opportunities",
    fields: [
      { id: "riskScore", label: "Risk score", type: "number", modes: ["raw", "inverse"] },
      { id: "amount", label: "Amount", type: "currency", modes: ["ratio"], capHint: 2000000 },
      { id: "probability", label: "Stage probability", type: "percent", modes: ["percent", "ratio"] },
      { id: "stageAge", label: "Days in stage", type: "number", modes: ["inverse", "ratio"] },
      { id: "multiThread", label: "Multi-thread count", type: "number", modes: ["ratio"] },
      { id: "meetings", label: "Meetings held", type: "number", modes: ["ratio"] },
      { id: "lastActivity", label: "Days since activity", type: "number", modes: ["inverse", "ratio"] },
      { id: "closeOffset", label: "Days to close", type: "number", modes: ["inverse", "ratio"] },
    ],
  },
  {
    entity: "rep",
    label: "Reps",
    fields: [
      { id: "attainmentQ", label: "Q attainment", type: "percent", modes: ["percent", "ratio"] },
      { id: "pipelineCoverage", label: "Pipeline coverage", type: "ratio", modes: ["ratio"] },
      { id: "winRate", label: "Win rate", type: "percent", modes: ["percent", "ratio"] },
      { id: "activitiesWk", label: "Activities / week", type: "number", modes: ["ratio"] },
      { id: "lastWonDays", label: "Days since last win", type: "number", modes: ["inverse", "ratio"] },
    ],
  },
  {
    entity: "renewal",
    label: "Renewals",
    fields: [
      { id: "churnSig", label: "Churn signal", type: "number", modes: ["raw", "inverse"] },
      { id: "arr", label: "ARR", type: "currency", modes: ["ratio"] },
      { id: "usageDelta", label: "Usage delta", type: "percent", modes: ["percent", "inverse"] },
    ],
  },
  {
    entity: "campaign",
    label: "Campaigns",
    fields: [
      { id: "pipelineRatio", label: "Pipeline ratio", type: "ratio", modes: ["ratio"] },
      { id: "cac", label: "CAC", type: "currency", modes: ["inverse", "ratio"] },
      { id: "sqls", label: "SQL count", type: "number", modes: ["ratio"] },
    ],
  },
  {
    entity: "account",
    label: "Accounts",
    fields: [
      { id: "arr", label: "ARR", type: "currency", modes: ["ratio"] },
      { id: "lastTouch", label: "Days since touch", type: "number", modes: ["inverse", "ratio"] },
    ],
  },
];

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object") return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  Object.keys(patch).forEach(k => {
    if (patch[k] && typeof patch[k] === "object" && !Array.isArray(patch[k]) && typeof base[k] === "object") {
      out[k] = deepMerge(base[k], patch[k]);
    } else {
      out[k] = patch[k];
    }
  });
  return out;
}

function loadScoringConfig() {
  try {
    const raw = localStorage.getItem(SCORING_STORAGE_KEY);
    if (raw) return deepMerge(DEFAULT_SCORING_CONFIG, JSON.parse(raw));
  } catch (e) {}
  return deepMerge(DEFAULT_SCORING_CONFIG, {});
}

function saveScoringConfig(cfg) {
  try { localStorage.setItem(SCORING_STORAGE_KEY, JSON.stringify(cfg)); } catch (e) {}
}

function publishScoringConfig(cfg) {
  const prev = window.__RCR_SCORING__ || loadScoringConfig();
  const next = deepMerge(DEFAULT_SCORING_CONFIG, cfg);
  window.__RCR_SCORING__ = next;
  saveScoringConfig(next);
  if (window.RD && window.refreshProblemZones) window.refreshProblemZones();
  try {
    window.dispatchEvent(new CustomEvent("rcr-scoring-change", { detail: next }));
  } catch (e) {}
  if (window.onScoringConfigApplied) {
    try { window.onScoringConfigApplied(prev, next); } catch (e) {}
  } else if (window.rebuildAlertsFromScoring) {
    window.rebuildAlertsFromScoring(next);
  }
  return next;
}

function getScoringConfig() {
  return window.__RCR_SCORING__ || publishScoringConfig(loadScoringConfig());
}

function pctToDecimal(pct) {
  return typeof pct === "number" && pct > 1 ? pct / 100 : pct;
}

function coldAttainmentMax(cfg) {
  return pctToDecimal(cfg.problemZones.coldRepAttainmentMax);
}

function isStalledDeal(deal, cfg) {
  if (!deal || deal.stage.startsWith("Closed")) return false;
  cfg = cfg || getScoringConfig();
  return deal.riskScore >= cfg.dealRisk.problemMin;
}

function isColdRep(rep, cfg) {
  if (!rep || !rep.ramped) return false;
  cfg = cfg || getScoringConfig();
  return rep.attainmentQ < coldAttainmentMax(cfg);
}

function computeProblemZones(cfg) {
  cfg = cfg || getScoringConfig();
  const pz = cfg.problemZones;
  const riskMin = cfg.dealRisk.problemMin;
  const coldMax = coldAttainmentMax(cfg);
  if (!window.RD) {
    return { stalled: 0, slipped: 0, churnRisk: 0, coldReps: 0, lowROICampaigns: 0 };
  }
  return {
    stalled: window.RD.DEALS.filter(d => d.riskScore >= riskMin && !d.stage.startsWith("Closed")).length,
    slipped: pz.slippedUsesFlag !== false
      ? window.RD.DEALS.filter(d => d.slippedQ && !d.stage.startsWith("Closed")).length
      : 0,
    churnRisk: window.RD.RENEWALS.filter(r => r.churnSig >= pz.churnRiskMin && r.status !== "Closed").length,
    coldReps: window.RD.REPS.filter(r => r.ramped && r.attainmentQ < coldMax).length,
    lowROICampaigns: window.RD.CAMPAIGNS.filter(
      c => c.pipelineRatio < pz.lowCampaignPipeRatioMax && c.status === "Active"
    ).length,
  };
}

function refreshProblemZones() {
  if (!window.RD) return;
  window.RD.problemZones = computeProblemZones();
}

function computeDealRiskScore(deal, cfg) {
  if (!deal) return 0;
  if (deal.stage.startsWith("Closed")) return 0;
  cfg = cfg || getScoringConfig();
  const dr = cfg.dealRisk;
  const factorCt = (deal.riskFactors && deal.riskFactors.length) || 0;
  let score = deal.stageAge * dr.stageAgeMultiplier
    + factorCt * dr.pointsPerRiskFactor;
  if (deal.closeOffset < dr.lateStageCloseDays && deal.stage === "Proposal") {
    score += dr.lateStageProposalBonus;
  }
  return Math.min(99, Math.round(score));
}

function buildDealAIScore(deal, acct, cfg) {
  cfg = cfg || getScoringConfig();
  const ai = cfg.dealAI;
  const factors = [];

  const rep = window.RD.findRep(deal.ownerId);
  const repGood = pctToDecimal(ai.repAttainmentGoodPct);

  if (ai.factors.find(f => f.id === "repHistory" && f.enabled !== false) && rep) {
    const repFactor = rep.winRate * (rep.ramped ? 1 : 0.7) * (rep.attainmentQ >= repGood ? 1.1 : 0.85);
    const f = ai.factors.find(x => x.id === "repHistory");
    factors.push({
      label: f.label,
      score: Math.round(repFactor * 100),
      detail: rep.name + " · WR " + Math.round(rep.winRate * 100) + "% · att " + Math.round(rep.attainmentQ * 100) + "%",
      weight: f.weight,
    });
  }

  if (ai.factors.find(f => f.id === "vertical" && f.enabled !== false)) {
    const verticalWins = window.RD.DEALS.filter(d => d.stage === "Closed Won" && d.vertical === deal.vertical).length;
    const verticalAll = window.RD.DEALS.filter(d => d.vertical === deal.vertical).length;
    const vertRate = verticalAll ? verticalWins / verticalAll : 0.2;
    const f = ai.factors.find(x => x.id === "vertical");
    factors.push({
      label: f.label,
      score: Math.round(vertRate * 250),
      detail: deal.vertical + " · " + verticalWins + "/" + verticalAll + " won historically",
      weight: f.weight,
    });
  }

  if (ai.factors.find(f => f.id === "icp" && f.enabled !== false)) {
    const segScore = deal.segment === "ENT" ? 85 : deal.segment === "MM" ? 72 : 55;
    const f = ai.factors.find(x => x.id === "icp");
    factors.push({
      label: f.label,
      score: segScore,
      detail: deal.segment + " · " + deal.region + (acct ? " · " + acct.employees.toLocaleString() + " emp" : ""),
      weight: f.weight,
    });
  }

  if (ai.factors.find(f => f.id === "source" && f.enabled !== false)) {
    const camp = window.RD.CAMPAIGNS.find(c => c.name === deal.campaign);
    const sourceScore = camp ? Math.min(95, Math.round((camp.pipelineRatio / 8) * 100)) : 55;
    const f = ai.factors.find(x => x.id === "source");
    factors.push({
      label: f.label,
      score: sourceScore,
      detail: deal.campaign + (camp ? " · " + camp.pipelineRatio + "× pipe ratio" : ""),
      weight: f.weight,
    });
  }

  if (ai.factors.find(f => f.id === "engagement" && f.enabled !== false)) {
    const engScore = Math.min(95, Math.round(deal.meetings * 4 + deal.multiThread * 10 + (30 - Math.min(30, deal.lastActivity))));
    const f = ai.factors.find(x => x.id === "engagement");
    factors.push({
      label: f.label,
      score: engScore,
      detail: deal.meetings + " mtg · " + deal.multiThread + " threads · last " + deal.lastActivity + "d",
      weight: f.weight,
    });
  }

  if (ai.factors.find(f => f.id === "risk" && f.enabled !== false)) {
    const f = ai.factors.find(x => x.id === "risk");
    factors.push({
      label: f.label,
      score: 100 - deal.riskScore,
      detail: deal.riskFactors.length + " flags" + (deal.riskFactors[0] ? " · " + deal.riskFactors[0] : ""),
      weight: f.weight,
      inverse: true,
    });
  }

  if (ai.factors.find(f => f.id === "stage" && f.enabled !== false)) {
    const f = ai.factors.find(x => x.id === "stage");
    factors.push({
      label: f.label,
      score: Math.round(deal.probability * 100),
      detail: deal.stage + " · " + Math.round(deal.probability * 100) + "% prob · " + deal.stageAge + "d in stage",
      weight: f.weight,
    });
  }

  const weightSum = factors.reduce((s, f) => s + f.weight, 0) || 1;
  const compositeRaw = factors.reduce((s, f) => s + (f.score * (f.weight / weightSum)), 0);
  const composite = Math.max(ai.compositeMin, Math.min(ai.compositeMax, Math.round(compositeRaw)));

  const tier = composite >= ai.tierLikelyMin
    ? { label: "LIKELY", tone: "up", color: "var(--green)" }
    : composite >= ai.tierWatchMin
      ? { label: "WATCH", tone: "fl", color: "var(--yellow)" }
      : { label: "AT RISK", tone: "dn", color: "var(--red)" };

  const top = [...factors].sort((a, b) => b.score - a.score)[0];
  const bot = [...factors].sort((a, b) => a.score - b.score)[0];
  const rationale = factors.length
    ? "DRIVERS: " + top.label.toLowerCase() + " (" + top.score + ") boosts confidence; "
      + bot.label.toLowerCase() + " (" + bot.score + ") drags it. "
      + (deal.riskScore >= cfg.dealRisk.problemMin ? "Stage age and risk signals dominate."
        : deal.multiThread < ai.thinThreadMax ? "Thread coverage thin — single-threaded deals close 38% less."
          : composite >= ai.tierLikelyMin ? "All factors in band; protect close path."
            : "Mixed signals — needs explicit close plan in next 7d.")
    : "No scoring factors enabled — check Admin scoring settings.";

  return { factors, composite, tier, rationale, weightSum };
}

function computeRepCompetencyScoresWithConfig(rep, cfg) {
  cfg = cfg || getScoringConfig();
  const c = cfg.coaching;
  const deals = window.RD.dealsForRep(rep.id);
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const winRate = won.length + lost.length > 0 ? won.length / (won.length + lost.length) : 0;

  const clamp = (n) => Math.max(c.scoreMin, Math.min(c.scoreMax, Math.round(n)));

  const discoveryScore = clamp(60 + (winRate - 0.25) * 100 + (rep.cycleAvg < 60 ? 10 : -10));
  const avgThreads = open.length ? open.reduce((s, d) => s + d.multiThread, 0) / open.length : 0;
  const mtScore = clamp(avgThreads * c.multithreadMultiplier + 20);

  const teamAvgWon = window.RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s, d) => s + d.amount, 0)
    / Math.max(1, window.RD.DEALS.filter(d => d.stage === "Closed Won").length);
  const repAvgWon = won.length ? won.reduce((s, d) => s + d.amount, 0) / won.length : teamAvgWon;
  const negScore = clamp(50 + (repAvgWon / teamAvgWon - 1) * 50 + winRate * 40);

  const commitOpen = open.filter(d => d.forecast === "Commit");
  const slippedCt = deals.filter(d => d.slippedQ).length;
  const fcstScore = clamp(80 - slippedCt * c.slippedPenalty + (commitOpen.length > 0 ? 10 : -5));

  const compDeals = deals.filter(d => d.competitor);
  const compWon = compDeals.filter(d => d.stage === "Closed Won").length;
  const compLost = compDeals.filter(d => d.stage === "Closed Lost").length;
  const compRate = compWon + compLost > 0 ? compWon / (compWon + compLost) : winRate;
  const compScore = clamp(40 + compRate * 80);

  const teamActivities = window.RD.REPS.reduce((s, r) => s + r.activitiesWk, 0) / window.RD.REPS.length;
  const actScore = clamp(50 + (rep.activitiesWk / teamActivities - 1) * 50);

  const pipeScore = clamp(40 + rep.pipelineCoverage * c.pipeCoverageMultiplier);

  const expansionDeals = deals.filter(d => d.name.includes("Expansion") || d.name.includes("Renewal"));
  const expScore = clamp(45 + expansionDeals.length * 10 + winRate * 30);

  return {
    discovery: discoveryScore,
    multithread: mtScore,
    negotiation: negScore,
    forecast: fcstScore,
    competitive: compScore,
    activity: actScore,
    pipegen: pipeScore,
    expansion: expScore,
  };
}

function gradeFromScore(score, cfg) {
  cfg = cfg || getScoringConfig();
  const bands = (cfg.gradeBands || DEFAULT_SCORING_CONFIG.gradeBands).slice().sort((a, b) => b.min - a.min);
  const band = bands.find(b => score >= b.min) || bands[bands.length - 1];
  return band || { label: "—", min: 0, tone: "fl" };
}

function competencyTone(score, cfg) {
  return gradeFromScore(score, cfg).tone;
}

function getRecordsForEntity(entity) {
  if (!window.RD) return [];
  if (entity === "deal") return window.RD.DEALS;
  if (entity === "rep") return window.RD.REPS;
  if (entity === "renewal") return window.RD.RENEWALS;
  if (entity === "campaign") return window.RD.CAMPAIGNS;
  if (entity === "account") return window.RD.ACCOUNTS;
  return [];
}

function getFieldValue(record, fieldId) {
  if (!record) return null;
  if (fieldId === "attainmentQ" && record.quotaQ != null) return record.attainmentQ;
  return record[fieldId];
}

function normalizeComponent(value, mode, cap) {
  if (value == null || Number.isNaN(+value)) return 0;
  const v = +value;
  const c = cap || 100;
  if (mode === "inverse") return Math.max(0, Math.min(100, (1 - v / c) * 100));
  if (mode === "percent") return Math.max(0, Math.min(100, (v / c) * 100));
  if (mode === "raw") return Math.max(0, Math.min(100, v));
  return Math.max(0, Math.min(100, (v / c) * 100));
}

function evaluateCustomMetric(metric, record, cfg) {
  if (!metric || metric.enabled === false || !metric.components || !metric.components.length) return null;
  const weightSum = metric.components.reduce((s, c) => s + (c.weight || 0), 0) || 1;
  let total = 0;
  const breakdown = metric.components.map(c => {
    const raw = getFieldValue(record, c.fieldId);
    const score = normalizeComponent(raw, c.mode || "ratio", c.cap || 100);
    total += score * ((c.weight || 0) / weightSum);
    return { ...c, raw, score: Math.round(score) };
  });
  const composite = Math.round(total);
  return { composite, grade: gradeFromScore(composite, cfg), breakdown };
}

function evaluateScorecard(scorecard, cfg) {
  cfg = cfg || getScoringConfig();
  if (!scorecard || scorecard.enabled === false) return [];
  const metrics = (cfg.customMetrics || []).filter(m => (scorecard.metricIds || []).includes(m.id));
  const records = getRecordsForEntity(scorecard.entity).slice(0, 12);
  return records.map(r => {
    const parts = metrics.map(m => evaluateCustomMetric(m, r, cfg)).filter(Boolean);
    const composite = parts.length
      ? Math.round(parts.reduce((s, p) => s + p.composite, 0) / parts.length)
      : null;
    const label = r.name || r.account || r.id;
    return { id: r.id, label, composite, grade: composite != null ? gradeFromScore(composite, cfg) : null, parts };
  });
}

function catalogForEntity(entity) {
  return MEASURABLE_CATALOG.find(c => c.entity === entity) || { entity, label: entity, fields: [] };
}

function scoringPreview(cfg) {
  cfg = cfg || getScoringConfig();
  if (!window.RD) return null;
  const pz = computeProblemZones(cfg);
  const dr = cfg.dealRisk;
  return {
    problemZones: pz,
    dealsAtRisk: window.RD.DEALS.filter(d => d.riskScore >= dr.problemMin && !d.stage.startsWith("Closed")).length,
    renewalsAtRisk: window.RD.RENEWALS.filter(r => r.churnSig >= cfg.renewal.riskMin && r.status !== "Closed").length,
    coldReps: window.RD.REPS.filter(r => isColdRep(r, cfg)).length,
    weightSum: (cfg.dealAI.factors || []).filter(f => f.enabled !== false).reduce((s, f) => s + f.weight, 0),
  };
}

function installScoringOnRd() {
  if (!window.RD) return;
  window.RD.getScoringConfig = getScoringConfig;
  window.RD.scoring = {
    get: getScoringConfig,
    isStalledDeal,
    isColdRep,
    computeProblemZones,
    computeDealRiskScore,
    buildDealAIScore,
    computeRepScores: computeRepCompetencyScoresWithConfig,
    competencyTone,
  };
}

publishScoringConfig(loadScoringConfig());
if (window.RD) {
  installScoringOnRd();
  refreshProblemZones();
}
window.addEventListener("rcr-scoring-change", () => {
  installScoringOnRd();
  refreshProblemZones();
});

Object.assign(window, {
  DEFAULT_SCORING_CONFIG,
  MEASURABLE_CATALOG,
  loadScoringConfig,
  saveScoringConfig,
  publishScoringConfig,
  getScoringConfig,
  deepMerge,
  computeProblemZones,
  refreshProblemZones,
  isStalledDeal,
  isColdRep,
  buildDealAIScore,
  computeRepCompetencyScoresWithConfig,
  competencyTone,
  gradeFromScore,
  evaluateCustomMetric,
  evaluateScorecard,
  catalogForEntity,
  getRecordsForEntity,
  scoringPreview,
});
