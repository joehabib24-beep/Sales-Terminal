/* =========================================================================
   HOME HUB — circular intent orbit (10 lanes + center hub)
   ========================================================================= */

const { useState, useEffect, useMemo } = React;

const HUB_STORAGE_KEY = "rcr_home_start";
const HUB_LAST_LANE_KEY = "rcr_hub_last_lane";
const HUB_PERIOD_KEY = "rcr_hub_period";

const HUB_PERIOD_WHEN = [
  { id: "current", label: "Current" },
  { id: "last", label: "Last" },
  { id: "future", label: "Future" },
];

const HUB_PERIOD_GRAIN = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "quarter", label: "Quarter" },
];
const HUB_GRR_TARGET = 0.92;
const HUB_NRR_TARGET = 1.05;
const HUB_WATCH_MAX = 6;
/** Fixed rails — keep in sync with home-hub.css (--hub-left-rail-w / --hub-right-rail-w) */
const HUB_LEFT_RAIL = 252;
const HUB_RIGHT_RAIL = 220;
/** Min gap between orbit card AABB and rail edge (px) */
const HUB_ORBIT_SIDE_GUTTER = 24;
const ORBIT_LANES = 10;
/** Degrees between lanes; first lane at 12 o'clock */
const ORBIT_STEP = 360 / ORBIT_LANES;
const HUB_CARD_W = 260;
const HUB_CARD_H = 212;
/** Min edge gap between orbit cards (px) — includes shadow / hover scale slack */
const HUB_ORBIT_GAP = 12;
/** Fixed footer + safe area — keep in sync with .home-hub-footer-corner */
const HUB_FOOTER_RESERVE = 200;
/** Stage top inset — period lives in left rail, not fixed top-center */
const HUB_TOP_CHROME = 44;
const HUB_BOTTOM_CHROME = HUB_FOOTER_RESERVE;

/** Axis-aligned card bounds at each lane angle (origin-centered) */
function orbitCardRects(rx, ry, cardW, cardH, angles) {
  const hw = cardW / 2;
  const hh = cardH / 2;
  return angles.map((deg) => {
    const a = (deg * Math.PI) / 180;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    return { l: x - hw, r: x + hw, t: y - hh, b: y + hh };
  });
}

function orbitRectsOverlap(a, b, gap) {
  return !(a.r + gap <= b.l || b.r + gap <= a.l || a.b + gap <= b.t || b.b + gap <= a.t);
}

function orbitCardsClear(rx, ry, cardW, cardH, gap, angles) {
  const rects = orbitCardRects(rx, ry, cardW, cardH, angles);
  for (let i = 0; i < ORBIT_LANES; i++) {
    for (let j = i + 1; j < ORBIT_LANES; j++) {
      if (orbitRectsOverlap(rects[i], rects[j], gap)) return false;
    }
  }
  return true;
}

/** Max ellipse radii — room for clearance without chord-model overshoot */
function orbitViewportCaps(cardW, cardH) {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const centerW = vw - HUB_LEFT_RAIL - HUB_RIGHT_RAIL;
  const shiftPad = Math.abs(ORBIT_CX_SHIFT) + HUB_ORBIT_SIDE_GUTTER;
  const fromVw = Math.floor((centerW - cardW - shiftPad * 2) / 2);
  const fromVh = Math.floor((vh - HUB_TOP_CHROME - HUB_BOTTOM_CHROME - cardH) / 2);
  const maxCenterSpan = Math.max(0, centerW - cardW - HUB_ORBIT_SIDE_GUTTER * 2);
  return {
    maxRx: Math.max(220, Math.min(fromVw, Math.floor(maxCenterSpan / 2))),
    maxRy: Math.max(200, fromVh),
    maxCenterW: maxCenterSpan,
  };
}

/** Smallest rx+ry within caps where all cards clear (AABB) */
function findMinClearingRadii(cardW, cardH, gap, angles, maxRx, maxRy) {
  let best = null;
  const minRx = Math.min(260, maxRx);
  const minRy = Math.min(220, maxRy);
  if (minRx < 200 || minRy < 180) return null;
  for (let rx = minRx; rx <= maxRx; rx += 2) {
    for (let ry = minRy; ry <= maxRy; ry += 2) {
      if (!orbitCardsClear(rx, ry, cardW, cardH, gap, angles)) continue;
      const score = rx + ry * 1.12;
      const bestScore = best ? best.rx + best.ry * 1.12 : Infinity;
      if (!best || score < bestScore) best = { rx, ry };
    }
  }
  return best;
}

/** Fit orbit inside viewport — scale cards down only when full size cannot clear */
function resolveOrbitFit(cardW, cardH, gap, angles, caps) {
  const fullSize = findMinClearingRadii(cardW, cardH, gap, angles, caps.maxRx, caps.maxRy);
  if (fullSize) {
    return { rx: fullSize.rx, ry: fullSize.ry, cardW, cardH };
  }

  let w = cardW;
  let h = cardH;
  for (let attempt = 0; attempt < 14; attempt++) {
    w = Math.max(200, Math.round(w * 0.94));
    h = Math.max(168, Math.round(h * 0.94));
    const fit = findMinClearingRadii(w, h, gap, angles, caps.maxRx, caps.maxRy);
    if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
  }
  return { rx: caps.maxRx, ry: caps.maxRy, cardW: w, cardH: h };
}

/**
 * Oval orbit — AABB clearance, capped to the visible canvas.
 */
function computeOrbitLayout() {
  const angles = Array.from({ length: ORBIT_LANES }, (_, i) => funnelPolarAngle(i));
  const boxPad = 44;
  const cardW = HUB_CARD_W;
  const cardH = HUB_CARD_H;
  const gap = HUB_ORBIT_GAP;
  const caps = orbitViewportCaps(cardW, cardH);
  const fit = resolveOrbitFit(cardW, cardH, gap, angles, caps);
  const orbitSpanW = fit.rx * 2 + fit.cardW;
  const boxW = Math.min(orbitSpanW + boxPad, (caps.maxCenterW || orbitSpanW) + boxPad);
  const boxH = fit.ry * 2 + fit.cardH + boxPad;

  return {
    radius: Math.round((fit.rx + fit.ry) / 2),
    rx: fit.rx,
    ry: fit.ry,
    cardW: fit.cardW,
    cardH: fit.cardH,
    boxW,
    boxH,
  };
}

/**
 * RevOps pipeline funnel — 12 o'clock clockwise:
 * 1 Marketing → 2 SDR activity → 3 Pipeline gen → 4 Deals →
 * 5 Forecast → 6 Closed won → 7 Coach → 8 Capacity → 9 Alerts → 10 Renewals
 */
const FUNNEL_RING = {
  demand: 0,
  activity: 1,
  campaigns: 2,
  pipeline: 3,
  forecast: 4,
  warroom: 5,
  coach: 6,
  capacity: 7,
  alerts: 8,
  renew: 9,
  pulse: -1,
  admin: -1,
};

const LANE_LABELS = {
  demand: "Marketing",
  activity: "SDR activity",
  campaigns: "Pipeline gen",
  pipeline: "Deals",
  forecast: "Forecast",
  warroom: "Closed won",
  coach: "Coaching",
  capacity: "Capacity",
  alerts: "Alerts",
  renew: "Renewals",
  pulse: "Priorities",
  admin: "Scoring",
};

/** Polar angle: 0° = 12 o'clock, clockwise */
function funnelPolarAngle(ring) {
  return -90 + ring * ORBIT_STEP;
}

function polarXY(cx, cy, rx, ry, deg) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
}

/** Shift orbit within the box — slight nudge right to balance left rail */
const ORBIT_CX_SHIFT = 16;
/** Nudge orbit up so bottom lanes clear the fixed footer */
const ORBIT_CY_SHIFT = -20;

function orbitCenter(boxW, boxH) {
  return {
    cx: boxW / 2 + ORBIT_CX_SHIFT,
    cy: boxH / 2 + ORBIT_CY_SHIFT,
  };
}

function slotPosition(ring, rx, ry, boxW, boxH) {
  const { cx, cy } = orbitCenter(boxW, boxH);
  const p = polarXY(cx, cy, rx, ry, funnelPolarAngle(ring));
  return { left: p.x, top: p.y };
}

function hubDeltaPct(cur, prev, suffix) {
  if (!prev) return { text: "—", tone: "fl" };
  const pct = Math.round(((cur - prev) / prev) * 100);
  const tone = pct >= 3 ? "up" : pct <= -3 ? "dn" : "fl";
  const sign = pct > 0 ? "+" : "";
  return { text: `${sign}${pct}% ${suffix}`, tone };
}

function synthRepActivity(RD, mult) {
  return RD.REPS.map((rep) => {
    let seed = rep.id.charCodeAt(rep.id.length - 1) + rep.quotaQ / 1000;
    const r = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const totalActs = Math.round(rep.activitiesWk * mult);
    const emails = Math.round(totalActs * (0.55 + r() * 0.3));
    const calls = Math.round(totalActs * (0.1 + r() * 0.2));
    const meetings = Math.round(rep.meetingsWk * mult);
    const emailReply = 0.025 + r() * 0.045;
    const callConnect = 0.1 + r() * 0.18;
    return { emails, calls, meetings, totalActs, emailReply, callConnect };
  });
}

function aggActivity(rows) {
  const sum = (k) => rows.reduce((s, x) => s + x[k], 0);
  const avg = (k) => (rows.length ? sum(k) / rows.length : 0);
  return {
    totalActs: sum("totalActs"),
    emails: sum("emails"),
    calls: sum("calls"),
    meetings: sum("meetings"),
    avgReply: avg("emailReply"),
    avgConnect: avg("callConnect"),
  };
}

const HUB_INTENTS = [
  {
    id: "demand", route: "marketing", accent: "#c084fc",
    action: "Inspect demand & campaigns",
    outcome: "Top-of-funnel marketing and pipeline influence",
    preview: "demand",
  },
  {
    id: "activity", route: "activity", accent: "#e879f9",
    action: "Review SDR activity",
    outcome: "Calls, emails, and rep engagement vs targets",
    preview: "activity",
  },
  {
    id: "campaigns", route: "campaigns", accent: "#a78bfa",
    action: "Grow pipeline generation",
    outcome: "Campaign ROI, SQL volume, and pipe created",
    preview: "campaigns",
  },
  {
    id: "pipeline", route: "deals", accent: "#60a5fa",
    action: "Work your deals",
    outcome: "Sort, filter, and advance open opportunities",
    preview: "pipeline",
  },
  {
    id: "forecast", route: "forecast", accent: "#fbbf24",
    action: "Pressure-test the number",
    outcome: "Commit, best case, and coverage vs target",
    preview: "forecast",
  },
  {
    id: "warroom", route: "warroom", accent: "#34d399",
    action: "Close won deals",
    outcome: "Deal-by-deal mission view to land the quarter",
    preview: "warroom",
  },
  {
    id: "coach", route: "coaching", accent: "#4ade80",
    action: "Coach the team",
    outcome: "Competency scores and rep drill-downs",
    preview: "coach",
  },
  {
    id: "capacity", route: "territory", accent: "#2dd4bf",
    action: "Plan territory & hiring",
    outcome: "Utilization, rebalance moves, and headcount signals",
    preview: "capacity",
  },
  {
    id: "alerts", route: null, handler: "alerts", accent: "#f87171",
    action: "Triage critical alerts",
    outcome: "Why it fired and the recommended next step",
    preview: "alerts",
  },
  {
    id: "renew", route: "renewreview", accent: "#f472b6",
    action: "Track renewals",
    outcome: "At-risk accounts, churn signals, and save plans",
    preview: "renew",
  },
  {
    id: "pulse", route: "dash", accent: "#7dd3fc",
    action: "See today's priorities",
    outcome: "Team Pulse, commit, and what to do first",
    preview: "pulse",
  },
  {
    id: "admin", route: "admin", accent: "#94a3b8",
    action: "Tune scoring rules",
    outcome: "Problem zones, AI weights, and alert logic",
    preview: "admin",
  },
];

function funnelRingFor(id) {
  return FUNNEL_RING[id] ?? 99;
}

function buildHubWatchCallouts(snap, ringNodes) {
  if (!snap) return [];
  const ids = new Set(ringNodes.map(n => n.id));
  const raw = [];

  const add = (intentId, text, score) => {
    if (!ids.has(intentId)) return;
    raw.push({
      intentId,
      laneLabel: LANE_LABELS[intentId] || intentId,
      text,
      score,
      ring: funnelRingFor(intentId),
    });
  };

  if (snap.crit >= 1) {
    add("alerts", snap.crit + " critical alert" + (snap.crit !== 1 ? "s" : "") + " — triage first", snap.crit * 3 + 20);
  }
  if (snap.stalled >= 3) {
    add("pipeline", snap.stalled + " stalled deals blocking flow", snap.stalled + 10);
  }
  if (snap.coldReps >= 1) {
    add("coach", snap.coldReps + " cold rep" + (snap.coldReps !== 1 ? "s" : "") + " — coach up", snap.coldReps * 18);
  }
  if (snap.capacityOverloaded >= 2) {
    add(
      "capacity",
      snap.capacityOverloaded + " overloaded " + (snap.capacityOverloaded === 1 ? "territory" : "territories"),
      snap.capacityOverloaded * 16
    );
  } else if (snap.capacityHire) {
    add("capacity", snap.capacityTopRec || "Hiring signal — review capacity plan", 72);
  }
  if (snap.renewAtRisk >= 1) {
    add("renew", snap.renewAtRisk + " at risk · churn " + snap.maxChurn, snap.renewAtRisk * 14);
  }
  if (snap.pctTarget < 90) {
    add("forecast", "Only " + snap.pctTarget + "% to target — revisit commit", 100 - snap.pctTarget + 8);
  }
  if (snap.pulse && snap.period?.isCurrent && snap.pulse.target > snap.pulse.closedWon) {
    const gap = snap.pulse.target - snap.pulse.closedWon - snap.commitAmt;
    if (gap > 0 && snap.pctTarget < 92) {
      add(
        "forecast",
        "Commit gap " + snap.fmt(gap) + " to callable — " + snap.pctTarget + "% covered",
        88 - snap.pctTarget + 12
      );
    }
  }
  if (snap.period?.isFuture && snap.gongPlan) {
    const g = snap.gongPlan;
    add(
      "activity",
      snap.gongConnected
        ? "Gong playbook · " + g.steps.toLocaleString() + " steps for " + (snap.period.span || "period")
        : "Connect Gong — " + g.steps.toLocaleString() + " steps expected",
      snap.gongConnected ? 58 : 70
    );
  }
  if (snap.capacityUndercap >= 2) {
    add(
      "capacity",
      snap.capacityUndercap + " under-utilized " + (snap.capacityUndercap === 1 ? "pod" : "pods"),
      snap.capacityUndercap * 14 + (snap.capacityAvgUtil < 75 ? 8 : 0)
    );
  }
  if (snap.capacityProjAtt < 88 && snap.capacityProjAtt > 0) {
    add("capacity", "Projected att. " + snap.capacityProjAtt + "% — rebalance territories", 76 - snap.capacityProjAtt);
  }
  if (snap.lowAttReps >= 2) {
    add("coach", snap.lowAttReps + " reps below 55% attainment", snap.lowAttReps * 15);
  }
  if (snap.slippedPipe > 0) {
    const slipScore = Math.min(85, Math.round(snap.slippedPipe / 120000));
    if (slipScore >= 12) {
      add("pipeline", snap.fmt(snap.slippedPipe) + " slipped · period", slipScore);
    }
  }
  if (snap.arrAtRisk > 0 && snap.renewAtRisk >= 1) {
    add("renew", snap.fmt(snap.arrAtRisk) + " ARR at risk across renewals", snap.arrAtRisk / 80000 + snap.renewAtRisk * 6);
  }
  if (snap.crit >= 1 && snap.topDeal && snap.topDeal !== "—") {
    add("warroom", "Top risk · " + snap.topDeal, snap.crit * 10 + 24);
  }
  if (snap.warn >= 4 && !raw.some(x => x.intentId === "alerts")) {
    add("alerts", snap.warn + " warnings in the queue", snap.warn);
  }
  if (snap.churnRisk >= 3 && snap.renewAtRisk < 1) {
    add("renew", snap.churnRisk + " churn signals in book", snap.churnRisk * 11);
  }

  const best = {};
  raw.forEach(it => {
    if (!best[it.intentId] || it.score > best[it.intentId].score) best[it.intentId] = it;
  });
  return Object.values(best)
    .sort((a, b) => b.score - a.score || a.ring - b.ring)
    .slice(0, HUB_WATCH_MAX);
}

function hubLaneHealth(intentId, snap) {
  if (!snap) return null;
  switch (intentId) {
    case "alerts":
      if (snap.crit >= 1) return "dn";
      if (snap.warn >= 4) return "fl";
      return "up";
    case "pipeline":
      if (snap.stalled >= 6) return "dn";
      if (snap.stalled >= 3) return "fl";
      return "up";
    case "coach":
      if (snap.coldReps >= 2) return "dn";
      if (snap.coldReps >= 1) return "fl";
      return "up";
    case "capacity":
      if (snap.capacityOverloaded >= 3 || snap.capacityHire) return "dn";
      if (snap.capacityOverloaded >= 1 || snap.capacityAvgUtil > 105) return "fl";
      if (snap.capacityAvgUtil < 70) return "fl";
      return "up";
    case "renew":
      if (snap.renewAtRisk >= 2 || snap.maxChurn >= 75) return "dn";
      if (snap.renewAtRisk >= 1) return "fl";
      return "up";
    case "forecast":
      if (snap.pctTarget < 70) return "dn";
      if (snap.pctTarget < 88) return "fl";
      return "up";
    case "warroom":
      if (snap.crit >= 2) return "dn";
      if (snap.crit >= 1) return "fl";
      return null;
    default:
      return null;
  }
}

function buildHubStoryline(snap) {
  if (!snap?.pulse) return null;
  const p = snap.pulse;
  const periodTag = snap.period?.span || p.periodLabel;
  const chunks = [periodTag];
  if (p.isFuture) {
    chunks.push(`${p.fmt(p.commitAmt)} commit pipeline · ${p.openCount} open opps`);
  } else if (p.isPast) {
    chunks.push(`${p.fmt(p.closedWon)} closed · ${p.pctBooked}% of ${p.periodLabel} target`);
  } else {
    chunks.push(`Day ${p.daysIn} · ${p.quarterLabel}`);
    chunks.push(`${p.fmt(p.closedWon)} won (${p.pctBooked}% of target)`);
  }
  if (snap.renewAtRisk >= 1) {
    chunks.push(`${snap.renewAtRisk} renewal${snap.renewAtRisk !== 1 ? "s" : ""} need attention`);
  } else if (snap.crit >= 1) {
    chunks.push(`${snap.crit} critical alert${snap.crit !== 1 ? "s" : ""}`);
  } else if (snap.stalled >= 4) {
    chunks.push(`${snap.stalled} stalled deals`);
  }
  return chunks.join(" · ");
}

function defaultHubPeriod() {
  return { when: "current", grain: "quarter" };
}

function readHubPeriod() {
  try {
    const q = new URLSearchParams(window.location.search);
    const periodParam = q.get("period");
    if (periodParam && periodParam.includes("-")) {
      const [when, grain] = periodParam.split("-");
      if (HUB_PERIOD_WHEN.some((w) => w.id === when) && HUB_PERIOD_GRAIN.some((g) => g.id === grain)) {
        return { when, grain };
      }
    }
    const when = q.get("when");
    const grain = q.get("grain");
    if (when && grain) return { when, grain };
    const saved = localStorage.getItem(HUB_PERIOD_KEY);
    if (saved) {
      const p = JSON.parse(saved);
      if (p.when && p.grain) return p;
    }
  } catch (e) {}
  return defaultHubPeriod();
}

function saveHubPeriod(period) {
  try { localStorage.setItem(HUB_PERIOD_KEY, JSON.stringify(period)); } catch (e) {}
}

/** Human label + scale factors for synth period slicing */
function hubPeriodMeta(period) {
  const when = period?.when || "current";
  const grain = period?.grain || "quarter";
  const span =
    when === "current"
      ? `This ${grain}`
      : when === "last"
        ? `Last ${grain}`
        : `Next ${grain}`;
  const grainMult = grain === "week" ? 0.26 : grain === "month" ? 0.74 : 1;
  const whenMult = when === "last" ? 0.88 : when === "future" ? 1.06 : 1;
  const targetMult = grain === "quarter" ? 1 : grain === "month" ? 1 / 3 : 1 / 13;
  return {
    when,
    grain,
    span,
    shortLabel: span,
    isFuture: when === "future",
    isPast: when === "last",
    isCurrent: when === "current",
    mult: grainMult * whenMult,
    grainMult,
    whenMult,
    targetMult,
  };
}

function hubScale(n, mult) {
  return Math.max(0, Math.round(n * mult));
}

function hubIntegrationConnected(id) {
  try {
    const raw = localStorage.getItem("rcr_integrations");
    if (!raw) return false;
    return JSON.parse(raw)[id]?.status === "connected";
  } catch (e) {
    return false;
  }
}

/** Gong playbook — expected touches for a forward-looking window */
function hubGongExpectedSteps(period, actWeekTotal) {
  const meta = hubPeriodMeta(period);
  const weekly = actWeekTotal || 2400;
  let steps;
  if (meta.grain === "week") steps = Math.round(weekly * (meta.isFuture ? 1.15 : 0.9));
  else if (meta.grain === "month") steps = Math.round(weekly * 4.2 * (meta.isFuture ? 1.1 : 0.92));
  else steps = Math.round(weekly * 13 * (meta.isFuture ? 1.08 : 0.94));
  return {
    steps,
    calls: Math.round(steps * 0.2),
    emails: Math.round(steps * 0.56),
    meetings: Math.round(steps * 0.14),
    connectTarget: 0.18,
  };
}

function readHubLaneFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get("lane");
  } catch (e) {
    return null;
  }
}

function syncHubUrl(open, laneId, period) {
  try {
    const url = new URL(window.location.href);
    if (open) {
      url.searchParams.set("hub", "1");
      if (laneId) url.searchParams.set("lane", laneId);
      else url.searchParams.delete("lane");
      if (period) {
        url.searchParams.set("period", `${period.when}-${period.grain}`);
        url.searchParams.delete("when");
        url.searchParams.delete("grain");
      }
    } else {
      url.searchParams.delete("hub");
      url.searchParams.delete("lane");
      url.searchParams.delete("period");
      url.searchParams.delete("when");
      url.searchParams.delete("grain");
    }
    window.history.replaceState({}, "", url);
  } catch (e) {}
}

function getDefaultAppRoute() {
  try {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v && v !== "home") return v;
    if (localStorage.getItem(HUB_STORAGE_KEY) === "dash") return "dash";
  } catch (e) {}
  return "home";
}

function setHomeStartPreference(pref) {
  try { localStorage.setItem(HUB_STORAGE_KEY, pref); } catch (e) {}
}

/** Renewal book bucket — aligned with Renewal Review */
function hubRenewalQuarterBucket(offset) {
  if (offset < 0) return "PAST";
  if (offset <= 50) return "Q2";
  if (offset <= 140) return "Q3";
  if (offset <= 230) return "Q4";
  return "Q1+1";
}

/** Q2 2026 calendar — aligned with BookingsPace / status bar */
function computeHubQuarterPulse(RD, period) {
  const meta = hubPeriodMeta(period);
  const QSTART = new Date(2026, 3, 1);
  const QEND = new Date(2026, 5, 30, 23, 59, 59);
  const today = new Date(2026, 4, 14);
  const msDay = 86400000;
  const daysInQ = Math.max(1, Math.round((today - QSTART) / msDay));
  const daysLeftQ = Math.max(0, Math.round((QEND - today) / msDay));
  const totalDaysQ = daysInQ + daysLeftQ;
  const grainDays = meta.grain === "week" ? 7 : meta.grain === "month" ? 30 : totalDaysQ;
  let daysIn = daysInQ;
  let daysLeft = daysLeftQ;
  let totalDays = totalDaysQ;
  let pctThrough = totalDays ? Math.min(100, Math.round((daysIn / totalDays) * 100)) : 0;

  if (meta.isFuture) {
    daysIn = 0;
    daysLeft = grainDays;
    totalDays = grainDays;
    pctThrough = 0;
  } else if (meta.isPast) {
    daysIn = grainDays;
    daysLeft = 0;
    totalDays = grainDays;
    pctThrough = 100;
  } else if (meta.grain === "week") {
    daysIn = Math.min(7, daysInQ);
    daysLeft = Math.max(0, 7 - daysIn);
    totalDays = 7;
    pctThrough = Math.min(100, Math.round((daysIn / 7) * 100));
  } else if (meta.grain === "month") {
    daysIn = Math.min(30, daysInQ);
    daysLeft = Math.max(0, 30 - daysIn);
    totalDays = 30;
    pctThrough = Math.min(100, Math.round((daysIn / 30) * 100));
  }

  const TARGET = Math.round(13_500_000 * meta.targetMult);
  const open = RD.DEALS.filter((d) => !d.stage.startsWith("Closed"));
  const closedWonRaw = RD.DEALS.filter((d) => d.stage === "Closed Won").reduce((s, d) => s + d.amount, 0);
  const closedWon = meta.isFuture
    ? hubScale(closedWonRaw, 0.12)
    : hubScale(closedWonRaw, meta.mult * (meta.isPast ? 0.96 : 1));
  const commitDeals = open.filter((d) => d.forecast === "Commit");
  const commitAmt = hubScale(
    commitDeals.reduce((s, d) => s + d.amount, 0),
    meta.isFuture ? 1.08 : meta.mult
  );
  const callable = closedWon + commitAmt * 0.32;
  const pctBooked = TARGET ? Math.round((closedWon / TARGET) * 100) : 0;
  const pctCallable = TARGET ? Math.min(99, Math.round((callable / TARGET) * 100)) : 0;
  const openCount = hubScale(open.length, meta.isFuture ? 1.05 : meta.mult);
  const openAmt = hubScale(open.reduce((s, d) => s + d.amount, 0), meta.isFuture ? 1.06 : meta.mult);

  const q2Book = RD.RENEWALS.filter((r) => hubRenewalQuarterBucket(r.offset) === "Q2");
  const q2Open = q2Book.filter((r) => r.status !== "Closed");
  const q2Closed = q2Book.filter((r) => r.status === "Closed");
  const q2BookArr = q2Book.reduce((s, r) => s + r.arr, 0);
  const q2OpenArr = q2Open.reduce((s, r) => s + r.arr, 0);
  const q2ClosedArr = q2Closed.reduce((s, r) => s + r.arr, 0);
  const renewPctArr = q2BookArr ? Math.round((q2ClosedArr / q2BookArr) * 100) : 0;
  const renewPctCnt = q2Book.length ? Math.round((q2Closed.length / q2Book.length) * 100) : 0;
  const atRisk = q2Open.filter((r) => r.churnSig > 65);
  const grrBase = 0.91;
  const nrrBase = 1.08;
  const grr = grrBase - (atRisk.length / Math.max(1, q2Open.length || q2Book.length)) * 0.05;
  const nrr = nrrBase;

  return {
    quarterLabel: "Q2 2026",
    periodLabel: meta.span,
    isFuture: meta.isFuture,
    isPast: meta.isPast,
    daysLeft,
    daysIn,
    totalDays,
    pctThrough,
    target: TARGET,
    closedWon,
    pctBooked,
    pctCallable,
    openCount,
    openAmt,
    commitAmt,
    commitCount: meta.isFuture
      ? hubScale(commitDeals.length, 1.04)
      : hubScale(commitDeals.length, meta.mult),
    grr,
    nrr,
    renewOpenCount: q2Open.length,
    renewOpenArr: q2OpenArr,
    renewBookCount: q2Book.length,
    renewClosedCount: q2Closed.length,
    renewPctArr,
    renewPctCnt,
    fmt: RD.fmtMoneyShort.bind(RD),
  };
}

function hubRenewalPulseRow(pulse) {
  const grrPct = Math.round(pulse.grr * 100);
  const nrrPct = Math.round(pulse.nrr * 100);
  const hasBookProgress = pulse.renewPctArr > 0 || pulse.renewPctCnt > 0;
  const bookDetail = hasBookProgress
    ? `${pulse.renewPctArr}% ARR closed · ${pulse.renewPctCnt}% accounts renewed`
    : `None closed yet · ${pulse.renewOpenCount} open · ${pulse.fmt(pulse.renewOpenArr)}`;
  return {
    id: "renew-retention",
    label: `Renewals · ${pulse.periodLabel || "Q2"}`,
    value: `GRR ${grrPct}% · NRR ${nrrPct}%`,
    detail: `Targets 92% / 105% · ${bookDetail}`,
    grrTone: pulse.grr >= HUB_GRR_TARGET ? "up" : "dn",
    nrrTone: pulse.nrr >= HUB_NRR_TARGET ? "up" : pulse.nrr >= 1 ? "fl" : "dn",
    grrPct,
    nrrPct,
    grrTargetPct: Math.round(HUB_GRR_TARGET * 100),
    nrrTargetPct: Math.round(HUB_NRR_TARGET * 100),
    tipGrr: "Gross retention — retained ARR ÷ up-for-renewal (excludes expansion). Org actual for the quarter.",
    tipNrr: "Net retention — renewed ARR plus expansion ÷ opening ARR. Target 105%+.",
    focusLane: "renew",
  };
}

function buildHubSnapshot(period) {
  try {
    const RD = window.RD;
    if (!RD) return null;
    const meta = hubPeriodMeta(period || defaultHubPeriod());
    const pz = RD.problemZones || {};
    const open = RD.DEALS.filter(d => !d.stage.startsWith("Closed"));
    const commitDeals = open.filter(d => d.forecast === "Commit");
    const commitAmt = commitDeals.reduce((s, d) => s + d.amount, 0);
    const topRisk = open.filter(d => d.riskScore >= 65).sort((a, b) => b.amount - a.amount)[0];
    const TARGET = 13_500_000;
    const closed = RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s, d) => s + d.amount, 0);
    const callable = closed + commitAmt * 0.32;
    const pctTarget = Math.min(99, Math.round((callable / TARGET) * 100));
    const stages = new Set(open.map(d => d.stage)).size;
    const ramped = RD.REPS.filter(r => r.ramped);
    const avgAtt = ramped.length
      ? ramped.reduce((s, r) => s + r.attainmentQ, 0) / ramped.length
      : 0;
    const atRisk = RD.RENEWALS.filter(r => r.churnSig > 65 && r.status !== "Closed");
    const maxChurn = atRisk.length ? Math.max(...atRisk.map(r => r.churnSig)) : 0;
    const sql = RD.CAMPAIGNS.reduce((s, c) => s + (c.sqls || 0), 0);
    const mql = RD.CAMPAIGNS.reduce((s, c) => s + (c.mqls || 0), 0);
    const pipeQtd = RD.CAMPAIGNS.reduce((s, c) => s + (c.oppsAmt || 0), 0);
    const spendQtd = RD.CAMPAIGNS.reduce((s, c) => s + (c.spend || 0), 0);
    const sqlPriorQ = Math.round(sql * 0.79);
    const pipePriorQ = Math.round(pipeQtd * 0.84);
    const openAmt = open.reduce((s, d) => s + d.amount, 0);
    const newPipe = (RD.stageBalance || []).reduce((s, st) => s + (st.added || 0), 0);
    const slippedPipe = (RD.stageBalance || []).reduce((s, st) => s + (st.slipped || 0), 0);
    const actMult = meta.grainMult * (meta.isPast ? 0.9 : meta.isFuture ? 1.02 : 1);
    const actNow = aggActivity(synthRepActivity(RD, actMult));
    const actLw = aggActivity(synthRepActivity(RD, actMult * 0.88));
    const actQtd = aggActivity(synthRepActivity(RD, actMult * (meta.grain === "quarter" ? 13 : meta.grain === "month" ? 4.2 : 1)));
    const gongConnected = hubIntegrationConnected("gong");
    const gongPlan = meta.isFuture ? hubGongExpectedSteps(period, actNow.totalActs) : null;
    const lowAttReps = RD.REPS.filter((r) => r.ramped && r.attainmentQ < 0.55).length;
    const renewSoon = RD.RENEWALS.filter((r) => r.offset >= 0 && r.offset <= 90 && r.status !== "Closed").length;
    const arrAtRisk = atRisk.reduce((s, r) => s + r.arr, 0);
    const crit = open.filter(d => d.riskScore >= 85).length;
    const warn = open.filter(d => d.riskScore >= 60 && d.riskScore < 85).length;
    const topPri = window.buildTeamPriorities
      ? (window.buildTeamPriorities(window.resolveScope ? window.resolveScope() : null)[0] || null)
      : null;
    const cap = window.hubTerritoryCapacitySnapshot
      ? window.hubTerritoryCapacitySnapshot(RD, meta)
      : null;

    return {
      commitAmt,
      commitCount: commitDeals.length,
      stalled: pz.stalled ?? 0,
      coldReps: pz.coldReps ?? 0,
      churnRisk: pz.churnRisk ?? atRisk.length,
      topDeal: topRisk
        ? (topRisk.account || "Deal").split(" ")[0] + " · " + RD.fmtMoneyShort(topRisk.amount)
        : "—",
      topPri: topPri ? `${topPri.pri || "P0"} · ${(topPri.title || "Act now").slice(0, 22)}` : "P0 · De-risk top deal",
      pctTarget,
      openCount: open.length,
      stages,
      avgAttPct: Math.round(avgAtt * 100),
      maxChurn,
      renewAtRisk: atRisk.length,
      sql,
      mql,
      pipeQtd,
      spendQtd,
      sqlPriorQ,
      pipePriorQ,
      openAmt,
      newPipe,
      slippedPipe,
      actNow,
      actLw,
      actQtd,
      actWeekTotal: actNow.totalActs,
      lowAttReps,
      renewSoon,
      arrAtRisk,
      crit,
      warn,
      fmt: RD.fmtMoneyShort.bind(RD),
      period: meta,
      gongConnected,
      gongPlan,
      capacityOverloaded: cap?.overloaded ?? 0,
      capacityUndercap: cap?.undercap ?? 0,
      capacityAvgUtil: cap?.avgUtil ?? 0,
      capacityProjAtt: cap?.projAttPct ?? 0,
      capacityHire: cap?.hireSignal ?? false,
      capacityTopRec: cap?.topRecTitle ?? null,
      capacityRecCount: cap?.recCount ?? 0,
      pulse: computeHubQuarterPulse(RD, period),
    };
  } catch (err) {
    console.error("buildHubSnapshot failed", err);
    return null;
  }
}

function useHubSnapshot(period) {
  const [snap, setSnap] = useState(() => buildHubSnapshot(period));

  useEffect(() => {
    const refresh = () => setSnap(buildHubSnapshot(period));
    refresh();
    window.addEventListener("rcr-scoring-change", refresh);
    window.addEventListener("rcr-scope-change", refresh);
    return () => {
      window.removeEventListener("rcr-scoring-change", refresh);
      window.removeEventListener("rcr-scope-change", refresh);
    };
  }, [period?.when, period?.grain]);

  return snap;
}

function HubPulseTargetBar({ label, pct, targetPct, tone, tip }) {
  const fill = Math.min(100, Math.round((pct / targetPct) * 100));
  return (
    <div className="home-hub-pulse-target" title={tip}>
      <div className="home-hub-pulse-target-head">
        <span className="home-hub-pulse-target-k">{label}</span>
        <span className={"home-hub-pulse-target-v " + (tone || "fl")}>{pct}%</span>
      </div>
      <div className="home-hub-pulse-target-track" aria-hidden="true">
        <div className={"home-hub-pulse-target-fill " + (tone || "fl")} style={{ width: fill + "%" }} />
        <span className="home-hub-pulse-target-mark" style={{ left: "100%" }} />
      </div>
    </div>
  );
}

function HubPeriodSelector({ period, onChange }) {
  const setWhen = (when) => onChange({ ...period, when });
  const setGrain = (grain) => onChange({ ...period, grain });
  const meta = hubPeriodMeta(period);

  return (
    <div className="home-hub-period" role="group" aria-label="Time period">
      <div className="home-hub-period-row">
        <span className="home-hub-period-axis-label">When</span>
        <div className="home-hub-period-chips">
          {HUB_PERIOD_WHEN.map((w) => (
            <button
              key={w.id}
              type="button"
              className={"home-hub-period-chip" + (period.when === w.id ? " on" : "")}
              aria-pressed={period.when === w.id}
              onClick={() => setWhen(w.id)}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>
      <div className="home-hub-period-row">
        <span className="home-hub-period-axis-label">Span</span>
        <div className="home-hub-period-chips">
          {HUB_PERIOD_GRAIN.map((g) => (
            <button
              key={g.id}
              type="button"
              className={"home-hub-period-chip" + (period.grain === g.id ? " on" : "")}
              aria-pressed={period.grain === g.id}
              onClick={() => setGrain(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>
      <p className="home-hub-period-caption">
        Viewing <strong>{meta.span}</strong>
        {period.when === "future" ? " · forecast & playbook" : period.when === "last" ? " · actuals" : " · live quarter"}
      </p>
    </div>
  );
}

function HubPulseRail({ pulse, focusLaneId, onFocusLane }) {
  if (!pulse) return null;
  const span = pulse.periodLabel || "This quarter";
  const rows = [
    {
      id: "days-left",
      label: pulse.isFuture ? `${span} · starts in` : pulse.isPast ? `${span} · complete` : "Days left in period",
      value: pulse.isPast ? "Done" : String(pulse.daysLeft),
      detail: pulse.isFuture
        ? `${pulse.totalDays} day window`
        : `Day ${pulse.daysIn} of ${pulse.totalDays}`,
    },
    {
      id: "pct-through",
      label: pulse.isFuture ? "Pipeline ahead" : "% through period",
      value: pulse.isFuture ? `${pulse.pctCallable}%` : `${pulse.pctThrough}%`,
      detail: pulse.isFuture ? "Callable if commit holds" : pulse.quarterLabel,
      bar: pulse.isFuture ? pulse.pctCallable : pulse.pctThrough,
    },
    {
      id: "open-deals",
      label: "Open deals",
      value: pulse.openCount.toLocaleString(),
      detail: `${pulse.fmt(pulse.openAmt)} · ${span}`,
    },
    {
      id: "closed",
      label: pulse.isFuture ? "Closed won (proj.)" : `Closed won · ${span}`,
      value: pulse.fmt(pulse.closedWon),
      detail: `${pulse.pctBooked}% of ${span} target`,
    },
    {
      id: "commit",
      label: "Commit",
      value: pulse.fmt(pulse.commitAmt),
      detail: `${pulse.commitCount} deal${pulse.commitCount === 1 ? "" : "s"}`,
    },
    {
      id: "renew-open",
      label: "Renewals open · Q2",
      value: String(pulse.renewOpenCount),
      detail: `${pulse.fmt(pulse.renewOpenArr)} ARR open`,
    },
    hubRenewalPulseRow(pulse),
  ];

  return (
    <aside className="home-hub-pulse-rail" aria-label="Quarter pulse">
      <h2 className="home-hub-pulse-title">Quarter pulse</h2>
      <p className="home-hub-pulse-asof">
        Demo · {pulse.periodLabel || pulse.quarterLabel} · refreshes on drill-down
      </p>
      <ul className="home-hub-pulse-list">
        {rows.map((r) => {
          const isRenew = r.id === "renew-retention";
          const renewFocused = isRenew && focusLaneId === "renew";
          return (
            <li
              key={r.id}
              className={
                "home-hub-pulse-item" +
                (isRenew ? " home-hub-pulse-item-clickable" : "") +
                (renewFocused ? " is-focused" : "")
              }
            >
              {isRenew ? (
                <button
                  type="button"
                  className="home-hub-pulse-item-btn"
                  onClick={() => onFocusLane && onFocusLane(r.focusLane === focusLaneId ? null : r.focusLane)}
                  title="Highlight renewals lane on the orbit"
                >
                  <span className="home-hub-pulse-k">{r.label}</span>
                  <span className="home-hub-pulse-v home-hub-pulse-retention">
                    <span className={r.grrTone} title={r.tipGrr}>GRR {r.grrPct}%</span>
                    <span className="home-hub-pulse-retention-sep"> · </span>
                    <span className={r.nrrTone} title={r.tipNrr}>NRR {r.nrrPct}%</span>
                  </span>
                  {r.detail && <span className="home-hub-pulse-d">{r.detail}</span>}
                  <div className="home-hub-pulse-targets">
                    <HubPulseTargetBar
                      label="GRR"
                      pct={r.grrPct}
                      targetPct={r.grrTargetPct}
                      tone={r.grrTone}
                      tip={r.tipGrr}
                    />
                    <HubPulseTargetBar
                      label="NRR"
                      pct={r.nrrPct}
                      targetPct={r.nrrTargetPct}
                      tone={r.nrrTone}
                      tip={r.tipNrr}
                    />
                  </div>
                </button>
              ) : (
                <>
                  <span className="home-hub-pulse-k">{r.label}</span>
                  <span className="home-hub-pulse-v">{r.value}</span>
                  {r.detail && <span className="home-hub-pulse-d">{r.detail}</span>}
                  {r.bar != null && (
                    <div className="home-hub-pulse-bar" aria-hidden="true">
                      <div className="home-hub-pulse-bar-fill" style={{ width: r.bar + "%" }} />
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function hubFmtVal(v, fmt) {
  if (v == null) return "—";
  if (typeof v === "number" && Math.abs(v) >= 1e6 && fmt) return fmt(v);
  if (typeof v === "number") return v.toLocaleString();
  return String(v);
}

/** Side-by-side period numbers (no charts) */
function hubPeriods(labels, values, fmt) {
  if (!labels?.length || !values?.length) return null;
  const last = values.length - 1;
  const format = fmt || ((v) => hubFmtVal(v));
  return labels.map((label, i) => ({
    label,
    value: format(values[i]),
    current: i === last,
  }));
}

function hubLaneMetrics(type, snap) {
  if (!snap) return [];
  const fmt = snap.fmt;
  const row = (id, label, value, delta, tone, periods) => ({
    id, label, value, delta: delta?.text, tone: delta?.tone || tone, periods,
  });

  switch (type) {
    case "activity": {
      const span = snap.period?.span || "This week";
      const w = hubDeltaPct(snap.actNow.totalActs, snap.actLw.totalActs, "vs prior");
      const c = hubDeltaPct(snap.actNow.calls, snap.actLw.calls, "calls");
      const e = hubDeltaPct(snap.actNow.emails, snap.actLw.emails, "email");
      const rows = [
        row("touches", `Activities · ${span}`, snap.actNow.totalActs.toLocaleString(), w, w.tone,
          hubPeriods(["Prior", span], [snap.actLw.totalActs, snap.actNow.totalActs])),
        row("calls", "Calls", snap.actNow.calls.toLocaleString(), c, c.tone,
          hubPeriods(["Prior", span], [snap.actLw.calls, snap.actNow.calls])),
        row("emails", "Emails", snap.actNow.emails.toLocaleString(), e, e.tone,
          hubPeriods(["Prior", span], [snap.actLw.emails, snap.actNow.emails])),
        row("connect", "Connect rate", `${Math.round(snap.actNow.avgConnect * 100)}%`, null, "fl",
          hubPeriods(["Prior", span], [snap.actLw.avgConnect, snap.actNow.avgConnect], (v) => `${Math.round(v * 100)}%`)),
      ];
      if (snap.period?.isFuture && snap.gongPlan) {
        const g = snap.gongPlan;
        rows.unshift(row(
          "gong-steps",
          snap.gongConnected ? "Gong · expected steps" : "Gong · playbook (connect to sync)",
          g.steps.toLocaleString(),
          { text: `${g.calls} calls · ${g.emails} email · ${g.meetings} mtg`, tone: "fl" },
          "fl",
          hubPeriods(["Calls", "Emails", "Meetings"], [g.calls, g.emails, g.meetings])
        ));
      }
      return rows;
    }
    case "demand":
    case "campaigns": {
      const sqlD = hubDeltaPct(snap.sql, snap.sqlPriorQ, "SQL QoQ");
      const pipeD = hubDeltaPct(snap.pipeQtd, snap.pipePriorQ, "pipe QoQ");
      return [
        row("sql", "SQL · QTD", snap.sql.toLocaleString(), sqlD, sqlD.tone,
          hubPeriods(["Prior Q", "QTD"], [snap.sqlPriorQ, snap.sql])),
        row("mql", "MQL · QTD", snap.mql.toLocaleString(), null, "fl",
          hubPeriods(["Prior Q", "QTD"], [Math.round(snap.mql * 0.82), snap.mql])),
        row("pipe", "Pipe created · QTD", fmt(snap.pipeQtd), pipeD, pipeD.tone,
          hubPeriods(["Prior Q", "QTD"], [snap.pipePriorQ, snap.pipeQtd], (v) => fmt(v))),
        row("spend", "Spend · QTD", fmt(snap.spendQtd), null, "fl",
          hubPeriods(["Prior Q", "QTD"], [Math.round(snap.spendQtd * 0.86), snap.spendQtd], (v) => fmt(v))),
        row("ratio", "Avg pipe ratio",
          snap.spendQtd ? `${(snap.pipeQtd / snap.spendQtd).toFixed(1)}×` : "—", null, "fl"),
      ];
    }
    case "pipeline": {
      const stalledD = { text: `${snap.stalled} blocking`, tone: snap.stalled >= 5 ? "dn" : "fl" };
      return [
        row("open-deals", "Open deals", String(snap.openCount), null, "fl",
          hubPeriods(["Last week", "Now"], [Math.round(snap.openCount * 0.92), snap.openCount])),
        row("open-pipe", "Open pipe", fmt(snap.openAmt), null, "fl",
          hubPeriods(["Last week", "Now"], [Math.round(snap.openAmt * 0.9), snap.openAmt], (v) => fmt(v))),
        row("new-pipe", "New pipe · period", fmt(snap.newPipe), null, "up",
          hubPeriods(["Prior period", "This period"], [Math.round(snap.newPipe * 0.7), snap.newPipe], (v) => fmt(v))),
        row("slipped-pipe", "Slipped · period", fmt(snap.slippedPipe), null, "dn",
          hubPeriods(["Prior period", "This period"], [Math.round(snap.slippedPipe * 1.15), snap.slippedPipe], (v) => fmt(v))),
        row("stalled", "Stalled deals", String(snap.stalled), stalledD, stalledD.tone),
      ];
    }
    case "forecast": {
      const tgt = hubDeltaPct(snap.pctTarget, snap.pctTarget - 4, "vs LW");
      return [
        row("callable", "Callable vs target", `${snap.pctTarget}%`, tgt, tgt.tone,
          hubPeriods(["2 wks ago", "Last week", "Now"], [snap.pctTarget - 6, snap.pctTarget - 2, snap.pctTarget], (v) => `${v}%`)),
        row("commit", "Commit", fmt(snap.commitAmt), null, "fl",
          hubPeriods(["Last week", "Now"], [Math.round(snap.commitAmt * 0.88), snap.commitAmt], (v) => fmt(v))),
        row("commit-count", "Deals in commit", String(snap.commitCount), null, "fl",
          hubPeriods(["Last week", "Now"], [Math.max(1, snap.commitCount - 3), snap.commitCount])),
        row("stalled-pipe", "Stalled in pipe", String(snap.stalled), null, snap.stalled >= 5 ? "dn" : "fl"),
      ];
    }
    case "warroom":
      return [
        row("top-deal", "Top deal", snap.topDeal, null, "fl"),
        row("commit", "Commit", fmt(snap.commitAmt), null, "fl"),
        row("in-commit", "In commit", String(snap.commitCount), null, "fl"),
        row("open-pipe", "Open pipe", fmt(snap.openAmt), null, "fl"),
      ];
    case "coach": {
      const att = hubDeltaPct(snap.avgAttPct, snap.avgAttPct - 3, "vs LW");
      return [
        row("attainment", "Avg attainment", `${snap.avgAttPct}%`, att, att.tone,
          hubPeriods(["Last week", "Now"], [snap.avgAttPct - 5, snap.avgAttPct], (v) => `${v}%`)),
        row("cold-reps", "Cold reps", String(snap.coldReps), null, snap.coldReps ? "dn" : "up"),
        row("low-att", "Below 55% att.", String(snap.lowAttReps), null, snap.lowAttReps ? "dn" : "up"),
        row("team-acts", "Team activities/wk", snap.actWeekTotal.toLocaleString(), null, "fl",
          hubPeriods(["Last week", "This week"], [snap.actLw.totalActs, snap.actNow.totalActs])),
      ];
    }
    case "capacity": {
      const span = snap.period?.span || "This quarter";
      const utilTone = snap.capacityAvgUtil > 105 ? "dn" : snap.capacityAvgUtil < 70 ? "fl" : "up";
      return [
        row("avg-util", `Org utilization · ${span}`, `${snap.capacityAvgUtil}%`, null, utilTone,
          hubPeriods(["Target low", "Target high", "Now"], [85, 100, snap.capacityAvgUtil], (v) => `${v}%`)),
        row("overloaded", "Overloaded territories", String(snap.capacityOverloaded), null, snap.capacityOverloaded ? "dn" : "up"),
        row("undercap", "Under-utilized", String(snap.capacityUndercap), null, snap.capacityUndercap > 3 ? "fl" : "up"),
        row("proj-att", "Projected attainment", `${snap.capacityProjAtt}%`, null, snap.capacityProjAtt >= 100 ? "up" : "fl"),
        row("hire-signal", "Top recommendation", snap.capacityTopRec || "Balanced", null, snap.capacityHire ? "dn" : "fl"),
      ];
    }
    case "renew":
      return [
        row("churn", "Max churn signal", String(snap.maxChurn), null, snap.maxChurn >= 70 ? "dn" : "fl",
          hubPeriods(["Last week", "Now"], [snap.maxChurn - 8, snap.maxChurn])),
        row("at-risk", "Accounts at risk", String(snap.renewAtRisk), null, snap.renewAtRisk ? "dn" : "up",
          hubPeriods(["Last month", "Now"], [Math.max(0, snap.renewAtRisk - 2), snap.renewAtRisk])),
        row("arr-risk", "ARR at risk", fmt(snap.arrAtRisk), null, "dn",
          hubPeriods(["Last month", "Now"], [Math.round(snap.arrAtRisk * 0.9), snap.arrAtRisk], (v) => fmt(v))),
        row("renew-soon", "Renewals · 90d", String(snap.renewSoon), null, "fl"),
      ];
    case "alerts":
      return [
        row("crit", "Critical open", String(snap.crit), null, snap.crit ? "dn" : "up",
          hubPeriods(["Last week", "Now"], [snap.crit + 4, snap.crit])),
        row("warn", "Warnings", String(snap.warn), null, snap.warn >= 8 ? "dn" : "fl",
          hubPeriods(["Last week", "Now"], [snap.warn + 6, snap.warn])),
        row("stalled", "Stalled deals", String(snap.stalled), null, "dn"),
        row("cold-reps", "Cold reps", String(snap.coldReps), null, snap.coldReps ? "dn" : "fl"),
      ];
    case "pulse":
      return [
        row("commit", "Commit", fmt(snap.commitAmt), null, "fl"),
        row("stalled", "Stalled", String(snap.stalled), null, "dn"),
        row("crit", "Critical", String(snap.crit), null, "dn"),
        row("priority", "Priority", snap.topPri, null, "fl"),
      ];
    case "admin":
      return [
        row("stalled-zones", "Stalled zones", String(snap.stalled), null, "dn"),
        row("cold-reps", "Cold reps", String(snap.coldReps), null, "fl"),
        row("renew-risk", "At-risk renewals", String(snap.renewAtRisk), null, "fl"),
      ];
    default:
      return [];
  }
}

function estimatePopoverHeight(rowCount) {
  return 38 + rowCount * 66;
}

function navigateHubMetric(node, metricId, { leaveHubToRoute, setAlerts, pick }) {
  if (node.handler === "alerts") {
    const offPage = { stalled: "deals", "cold-reps": "dash" };
    const dest = offPage[metricId];
    if (dest) {
      window.__HUB_FOCUS__ = { route: dest, focus: metricId };
      leaveHubToRoute(dest);
      return;
    }
    window.__HUB_FOCUS__ = { route: "__alerts__", focus: metricId };
    if (node.route) leaveHubToRoute(node.route, { alerts: true });
    else pick(node);
    return;
  }
  if (!node.route) {
    pick(node);
    return;
  }
  window.__HUB_FOCUS__ = { route: node.route, focus: metricId };
  leaveHubToRoute(node.route);
}

function applyHubMetricFocus(route) {
  document.querySelectorAll(".hub-metric-highlight").forEach((el) => {
    el.classList.remove("hub-metric-highlight");
  });
  const pending = window.__HUB_FOCUS__;
  if (!pending || pending.route === "__alerts__" || pending.route !== route) return;
  const aliases = {
    "commit-count": "commit",
    "stalled-pipe": "stalled",
    "new-pipe": "open-pipe",
    "low-att": "attainment",
    "team-acts": "touches",
    "stalled-zones": "stalled",
    "renew-risk": "at-risk",
    "priority": "commit",
    "crit": "crit",
  };
  const focus = aliases[pending.focus] || pending.focus;
  const highlight = () => {
    const el = document.querySelector(`[data-hub-focus="${focus}"]`);
    if (el) {
      el.classList.add("hub-metric-highlight");
      try { el.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
    }
    window.__HUB_FOCUS__ = null;
  };
  requestAnimationFrame(() => setTimeout(highlight, 60));
}

function applyHubAlertsFocus() {
  document.querySelectorAll(".hub-metric-highlight").forEach((el) => {
    el.classList.remove("hub-metric-highlight");
  });
  const pending = window.__HUB_FOCUS__;
  if (!pending || pending.route !== "__alerts__") return;
  const el = document.querySelector(`[data-hub-focus="${pending.focus}"]`);
  if (el) el.classList.add("hub-metric-highlight");
  window.__HUB_FOCUS__ = null;
}

function clampPopoverPos(x, y, w, h) {
  const pad = 12;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  let left = x + 18;
  let top = y + 14;
  if (left + w > vw - pad) left = x - w - 18;
  if (left < pad) left = pad;
  if (top + h > vh - pad) top = y - h - 14;
  if (top < pad) top = pad;
  if (top + h > vh - pad) top = vh - pad - h;
  return { left, top: Math.max(pad, top) };
}

function HubPopoverCompare({ periods }) {
  if (!periods?.length) return null;
  return (
    <div className="home-hub-pop-compare">
      {periods.map((p, i) => (
        <div key={i} className={"home-hub-pop-period" + (p.current ? " current" : "")}>
          <span className="home-hub-pop-period-lbl">{p.label}</span>
          <span className="home-hub-pop-period-val">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

function HubHoverPopover({ node, snap, x, y }) {
  const rows = hubLaneMetrics(node.preview, snap);
  const pos = clampPopoverPos(x, y, 280, estimatePopoverHeight(rows.length));
  return (
    <div
      className="home-hub-hover-popover"
      style={{ left: pos.left, top: pos.top, "--accent": node.accent }}
      role="tooltip"
    >
      <div className="home-hub-hover-popover-head">{LANE_LABELS[node.id]}</div>
      <div className="home-hub-hover-popover-rows">
        {rows.map((r) => (
          <div key={r.id} className="home-hub-hover-popover-row">
            <div className="home-hub-popover-row-top">
              <span className="home-hub-pop-k">{r.label}</span>
              <span className="home-hub-pop-v">{r.value}</span>
            </div>
            {r.delta && <span className={`home-hub-pop-d ${r.tone || "fl"}`}>{r.delta}</span>}
          </div>
        ))}
      </div>
      <p className="home-hub-hover-popover-hint">Click lane for full metrics →</p>
    </div>
  );
}

function HubMetricsSidebar({ node, snap, onClose, onOpenLane, onMetricClick }) {
  const rows = hubLaneMetrics(node.preview, snap) || [];
  return (
    <aside
      className="home-hub-metrics-panel is-open"
      style={{ "--accent": node.accent }}
      role="dialog"
      aria-label={LANE_LABELS[node.id] + " metrics"}
    >
      <div className="home-hub-metrics-head">
        <div className="home-hub-metrics-head-text">
          <span className="home-hub-metrics-eyebrow">Lane metrics</span>
          <h2 className="home-hub-metrics-title">{LANE_LABELS[node.id]}</h2>
          <p className="home-hub-metrics-sub">{node.action}</p>
        </div>
        <button type="button" className="home-hub-metrics-close" onClick={onClose} aria-label="Close metrics">
          ✕
        </button>
      </div>
      <div className="home-hub-metrics-rows">
        {!rows.length && (
          <p className="home-hub-metrics-empty">No metrics for this lane yet.</p>
        )}
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            className="home-hub-metrics-row"
            onClick={() => onMetricClick(node, r.id)}
          >
            <div className="home-hub-metrics-row-top">
              <span className="home-hub-pop-k">{r.label}</span>
              <span className="home-hub-pop-v">{r.value}</span>
            </div>
            {r.delta && <span className={`home-hub-pop-d ${r.tone || "fl"}`}>{r.delta}</span>}
            {r.periods && <HubPopoverCompare periods={r.periods} />}
            <span className="home-hub-metrics-row-go">Open in tool →</span>
          </button>
        ))}
      </div>
      <div className="home-hub-metrics-foot">
        <button type="button" className="home-hub-metrics-open-lane" onClick={() => onOpenLane(node)}>
          Open {LANE_LABELS[node.id]} →
        </button>
      </div>
    </aside>
  );
}

function hubCardSummary(type, snap) {
  const fmt = snap?.fmt || ((n) => "$" + Math.round(n / 1e6) + "M");
  switch (type) {
    case "demand":
    case "campaigns":
      return { value: snap ? snap.sql.toLocaleString() : "4,352", label: "SQL QTD" };
    case "activity": {
      const span = snap?.period?.span || "this week";
      if (snap?.period?.isFuture && snap.gongPlan) {
        return {
          value: snap.gongPlan.steps.toLocaleString(),
          label: snap.gongConnected ? `Gong steps · ${span}` : `Gong playbook · ${span}`,
        };
      }
      return {
        value: snap ? snap.actWeekTotal.toLocaleString() : "2.4k",
        label: `activities · ${span}`,
      };
    }
    case "pipeline":
      return { value: snap ? String(snap.openCount) : "48", label: "open deals" };
    case "forecast":
      return { value: snap ? `${snap.pctTarget}%` : "78%", label: "to target" };
    case "warroom": {
      const deal = snap ? snap.topDeal : "Atlas · $1.2M";
      const parts = deal.split(" · ");
      return { value: parts.length > 1 ? parts[parts.length - 1] : deal, label: parts[0] || "top deal" };
    }
    case "coach":
      return { value: snap ? `${snap.avgAttPct}%` : "72%", label: "avg attainment" };
    case "capacity":
      return {
        value: snap ? `${snap.capacityAvgUtil}%` : "94%",
        label: snap?.capacityHire ? "util · hire signal" : "org utilization",
      };
    case "renew": {
      const p = snap?.pulse;
      if (p) {
        const grrPct = Math.round(p.grr * 100);
        const nrrPct = Math.round(p.nrr * 100);
        return {
          split: true,
          grr: `GRR ${grrPct}%`,
          nrr: `NRR ${nrrPct}%`,
          grrTone: p.grr >= HUB_GRR_TARGET ? "up" : "dn",
          nrrTone: p.nrr >= HUB_NRR_TARGET ? "up" : p.nrr >= 1 ? "fl" : "dn",
          label: `${p.renewOpenCount} open · ${p.fmt(p.renewOpenArr)} · Q2`,
        };
      }
      return { value: snap ? String(snap.maxChurn) : "82", label: "max churn signal" };
    }
    case "alerts":
      return { value: snap ? String(snap.crit) : "3", label: "critical open" };
    case "pulse":
      return { value: snap ? fmt(snap.commitAmt) : "$11.4M", label: "commit" };
    case "admin":
      return { value: snap ? String(snap.stalled) : "12", label: "stalled zones" };
    default:
      return { value: "—", label: "live data" };
  }
}

function HubFunnelNavButton({ className, onClick, active, label, title }) {
  const dots = Array.from({ length: ORBIT_LANES }, (_, i) => i);
  return (
    <button
      type="button"
      className={"home-hub-orbit-btn" + (active ? " on" : "") + (className ? " " + className : "")}
      onClick={onClick}
      title={title || "Back to the funnel"}
      aria-label={title || "Back to the funnel"}
    >
      <svg className="home-hub-orbit-btn-icon" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="15.5" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.4" />
        {dots.map((i) => {
          const deg = -90 + i * ORBIT_STEP;
          const rad = (deg * Math.PI) / 180;
          const x = 20 + 15.5 * Math.cos(rad);
          const y = 20 + 15.5 * Math.sin(rad);
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === 0 ? 2.4 : 1.35}
              fill="currentColor"
              opacity={i === 0 ? 1 : 0.5}
            />
          );
        })}
        <circle cx="20" cy="20" r="2.8" fill="currentColor" opacity="0.9" />
      </svg>
      {label !== false && (
        <span className="home-hub-orbit-btn-label">{label || "Funnel"}</span>
      )}
    </button>
  );
}

function HubWatchSidebar({ items, hover, onGo, onHover, onLaneFocus }) {
  if (!items.length) return null;
  return (
    <aside className="home-hub-sidebar" aria-label="Areas to watch">
      <h2 className="home-hub-sidebar-title">Watch out</h2>
      <ul className="home-hub-sidebar-list">
        {items.map(item => (
          <li key={item.intentId}>
            <button
              type="button"
              className={"home-hub-bubble home-hub-bubble-watch" + (hover === item.intentId ? " on" : "")}
              onClick={() => onGo(item)}
              onMouseEnter={() => {
                onHover(item.intentId);
                if (onLaneFocus) onLaneFocus(item.intentId);
              }}
              onMouseLeave={() => {
                onHover(null);
                if (onLaneFocus) {
                  onLaneFocus((cur) => (cur === item.intentId ? null : cur));
                }
              }}
            >
              <span className="home-hub-bubble-lane">{item.laneLabel}</span>
              <span className="home-hub-bubble-text">{item.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function HubWatchMobile({ items, hover, onGo, onHover, onLaneFocus }) {
  if (!items.length) return null;
  return (
    <div className="home-hub-watch-mobile" aria-label="Areas to watch">
      {items.map(item => (
        <button
          key={item.intentId}
          type="button"
          className={"home-hub-bubble home-hub-bubble-watch" + (hover === item.intentId ? " on" : "")}
          onClick={() => onGo(item)}
          onMouseEnter={() => {
            onHover(item.intentId);
            if (onLaneFocus) onLaneFocus(item.intentId);
          }}
          onMouseLeave={() => {
            onHover(null);
            if (onLaneFocus) {
              onLaneFocus((cur) => (cur === item.intentId ? null : cur));
            }
          }}
        >
          <span className="home-hub-bubble-lane">{item.laneLabel}</span>
          <span className="home-hub-bubble-text">{item.text}</span>
        </button>
      ))}
    </div>
  );
}

function HubFunnelArrows({ nodes, boxW, boxH, rx, ry }) {
  const sorted = [...nodes].sort((a, b) => a.ring - b.ring);
  if (sorted.length < 2) return null;
  const { cx, cy } = orbitCenter(boxW, boxH);
  const arx = rx + 14;
  const ary = ry + 14;
  const paths = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const a1 = funnelPolarAngle(sorted[i].ring);
    const a2 = funnelPolarAngle(sorted[i + 1].ring);
    const p1 = polarXY(cx, cy, arx, ary, a1);
    const p2 = polarXY(cx, cy, arx, ary, a2);
    let delta = a2 - a1;
    if (delta < 0) delta += 360;
    const large = delta > 180 ? 1 : 0;
    paths.push(`M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${arx} ${ary} 0 ${large} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`);
  }

  return (
    <svg className="home-hub-funnel-arrows" width={boxW} height={boxH} aria-hidden="true">
      <defs>
        <marker id="hub-funnel-head" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="rgba(125, 211, 252, 0.85)" />
        </marker>
      </defs>
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill="none"
          stroke="rgba(125, 211, 252, 0.45)"
          strokeWidth="2"
          markerEnd="url(#hub-funnel-head)"
        />
      ))}
    </svg>
  );
}

function HubCard({
  node, onOpen, selected, hover, setHover, onSelect, snap,
  metricsOpen, onHoverMove, onHoverEnd,
  healthTone, isHot, gongBadge,
}) {
  const on = hover === node.id || selected;
  const summary = hubCardSummary(node.preview, snap);
  const trackHover = (e) => {
    if (!metricsOpen) onHoverMove(node, e.clientX, e.clientY);
  };

  return (
    <div
      className={
        "home-hub-card" +
        (on ? " on" : "") +
        (selected ? " selected" : "") +
        (healthTone ? " health-" + healthTone : "") +
        (isHot ? " is-hot" : "")
      }
      style={{ "--accent": node.accent }}
      tabIndex={0}
      onMouseEnter={(e) => { setHover(node.id); trackHover(e); }}
      onMouseMove={trackHover}
      onMouseLeave={() => { setHover(null); onHoverEnd(); }}
      onFocus={(e) => { setHover(node.id); trackHover(e); }}
      onBlur={() => { setHover(null); onHoverEnd(); }}
      onClick={() => onSelect(node)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(node);
        }
      }}
    >
      <span className="home-hub-card-accent" />
      {gongBadge && (
        <span className="home-hub-card-gong" title="Gong expected steps for this period">
          Gong
        </span>
      )}
      <span className="home-hub-card-lane">{LANE_LABELS[node.id]}</span>
      <span className="home-hub-card-step" aria-hidden="true">{node.ring + 1}</span>
      <div className="home-hub-card-body">
        <div className="home-hub-card-metric">
          {summary.split ? (
            <div className="home-hub-card-stat-split" aria-label={`${summary.grr}, ${summary.nrr}`}>
              <span className={"home-hub-card-stat-chip " + (summary.grrTone || "fl")}>{summary.grr}</span>
              <span className={"home-hub-card-stat-chip " + (summary.nrrTone || "fl")}>{summary.nrr}</span>
            </div>
          ) : (
            <span className="home-hub-card-stat">{summary.value}</span>
          )}
          <span className="home-hub-card-stat-label">{summary.label}</span>
        </div>
      </div>
      <div className="home-hub-card-copy">
        <span className="home-hub-card-action">{node.action}</span>
      </div>
      <button
        type="button"
        className="home-hub-card-go"
        onClick={(e) => { e.stopPropagation(); onOpen(node); }}
        aria-label={`Open ${LANE_LABELS[node.id]}`}
      >
        Open →
      </button>
    </div>
  );
}

function hubNucleusLine(text, max = 48) {
  if (!text) return "";
  const t = String(text).replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1) + "…";
}

/** Circular hub core — navigation anchor (no period / pulse duplication) */
function HubCenterNucleus({ ringNodes, hover, laneHighlight, watchCallouts }) {
  const laneCount = ringNodes?.length ?? ORBIT_LANES;
  const focusId = hover || laneHighlight || null;
  const focusNode = focusId ? ringNodes?.find((n) => n.id === focusId) : null;
  const focusLabel = focusNode ? LANE_LABELS[focusNode.id] : null;
  const topWatch = (watchCallouts || []).slice(0, 2);

  const ariaParts = [
    "Orbit funnel hub.",
    focusLabel
      ? `Highlighting ${focusLabel}. ${hubNucleusLine(focusNode?.outcome || focusNode?.action, 80)}`
      : `Marketing through renewals. ${laneCount} lanes on the ring.`,
    !focusLabel && topWatch.length
      ? topWatch.map((w) => `${w.laneLabel}: ${w.text}`).join(". ")
      : "",
    focusLabel ? "Enter for metrics or click Open." : "Click a lane card or use keys 1 through 9 and 0.",
  ].filter(Boolean);

  const ticks = Array.from({ length: ORBIT_LANES }, (_, i) => {
    const deg = (-90 + i * ORBIT_STEP) * (Math.PI / 180);
    return {
      x: 100 + 88 * Math.cos(deg),
      y: 100 + 88 * Math.sin(deg),
      major: i === 0,
    };
  });

  return (
    <div
      className={"home-hub-nucleus" + (focusLabel ? " is-focused" : "")}
      role="status"
      aria-label={ariaParts.join(" ")}
    >
      <svg className="home-hub-nucleus-svg" viewBox="0 0 200 200" aria-hidden="true">
        <g className="home-hub-nucleus-spin">
          <circle className="home-hub-nucleus-orbit" cx="100" cy="100" r="92" />
          {ticks.map((t, i) => (
            <circle
              key={i}
              className={"home-hub-nucleus-tick" + (t.major ? " major" : "")}
              cx={t.x}
              cy={t.y}
              r={t.major ? 3 : 1.8}
            />
          ))}
        </g>
        <circle className="home-hub-nucleus-glow" cx="100" cy="100" r="62" />
      </svg>
      <div className="home-hub-nucleus-core">
        {focusLabel ? (
          <>
            {focusNode?.ring >= 0 && (
              <span className="home-hub-nucleus-badge" aria-hidden="true">
                {focusNode.ring + 1}
              </span>
            )}
            <p className="home-hub-nucleus-title">{focusLabel}</p>
            <p className="home-hub-nucleus-outcome">
              {hubNucleusLine(focusNode.outcome || focusNode.action, 56)}
            </p>
            <p className="home-hub-nucleus-cta">Open →</p>
          </>
        ) : (
          <>
            <p className="home-hub-nucleus-title">Revenue funnel</p>
            <p className="home-hub-nucleus-meta">
              {laneCount} lane{laneCount === 1 ? "" : "s"} · clockwise
            </p>
            {topWatch.length > 0 ? (
              <ul className="home-hub-nucleus-watch" aria-label="Top areas to watch">
                {topWatch.map((w) => (
                  <li key={w.intentId} title={w.text}>
                    <span className="home-hub-nucleus-watch-lane">{w.laneLabel}</span>
                    <span className="home-hub-nucleus-watch-text">{hubNucleusLine(w.text, 44)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="home-hub-nucleus-hint">Click a card · keys 1–9, 0</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function HomeHubPage() {
  const { setRoute, setAlerts, scope, leaveHubToRoute, closeHubOverlay, hubOpen } = window.useApp();
  const [hover, setHover] = useState(null);
  const [selectedLane, setSelectedLane] = useState(null);
  const [laneHighlight, setLaneHighlight] = useState(null);
  const [hoverPopover, setHoverPopover] = useState(null);
  const [orbitSize, setOrbitSize] = useState(() => computeOrbitLayout());
  const [preferDash, setPreferDash] = useState(() => {
    try { return localStorage.getItem(HUB_STORAGE_KEY) === "dash"; } catch (e) { return false; }
  });
  const [period, setPeriod] = useState(() => readHubPeriod());
  const [periodExpanded, setPeriodExpanded] = useState(
    () => typeof window !== "undefined" && window.innerWidth > 1060,
  );
  const snap = useHubSnapshot(period);
  const periodMeta = useMemo(() => hubPeriodMeta(period), [period]);

  const onPeriodChange = (next) => {
    setPeriod(next);
    saveHubPeriod(next);
  };

  const roleId = scope?.roleId || (window.getRoleId ? window.getRoleId() : "all");

  const hubNodes = useMemo(() => {
    return HUB_INTENTS.filter(n => {
      if (n.handler === "alerts") return true;
      if (!n.route) return false;
      return window.isTabAllowed ? window.isTabAllowed(n.route, roleId) : true;
    }).map(n => ({ ...n, ring: funnelRingFor(n.id) }));
  }, [roleId]);

  const ringNodes = useMemo(() => {
    return Array.from({ length: ORBIT_LANES }, (_, i) => hubNodes.find(n => n.ring === i)).filter(Boolean);
  }, [hubNodes]);

  useEffect(() => {
    let timer;
    const update = () => setOrbitSize(computeOrbitLayout());
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 200);
    };
    update();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [ringNodes.length]);

  const watchCallouts = useMemo(() => buildHubWatchCallouts(snap, ringNodes), [snap, ringNodes]);
  const hotLaneId = watchCallouts[0]?.intentId || null;
  const storyline = useMemo(() => buildHubStoryline(snap), [snap]);
  const orbitFocusId = laneHighlight || (!selectedLane && hover ? hover : null);

  useEffect(() => {
    if (!hubOpen) return;
    syncHubUrl(true, laneHighlight, period);
  }, [hubOpen, laneHighlight, period]);

  /** Neutral orbit on open — do not restore ?lane= from URL or prior session */
  useEffect(() => {
    if (!hubOpen) return;
    setLaneHighlight(null);
    setHover(null);
    setSelectedLane(null);
    setHoverPopover(null);
  }, [hubOpen]);

  const pick = (node) => {
    if (node.handler === "alerts") {
      const fallback = ringNodes.find(x => x.route) || { route: "dash" };
      leaveHubToRoute(fallback.route, { alerts: true });
      return;
    }
    if (node.id === "activity" && snap?.period?.isFuture && snap.gongPlan && !snap.gongConnected) {
      try { sessionStorage.setItem("rcr_admin_tab", "integrations"); } catch (e) {}
      leaveHubToRoute("admin");
      return;
    }
    if (node.route) leaveHubToRoute(node.route);
  };

  const goCallout = (item) => {
    const node = hubNodes.find(n => n.id === item.intentId);
    if (node) pick(node);
  };

  const selectLane = (node) => {
    setHoverPopover(null);
    setSelectedLane(node);
    setLaneHighlight(node.id);
    try { localStorage.setItem(HUB_LAST_LANE_KEY, node.id); } catch (e) {}
  };
  const clearOrbitFocus = () => {
    setLaneHighlight(null);
    setHover(null);
    setHoverPopover(null);
  };

  const closeMetrics = () => {
    setSelectedLane(null);
    clearOrbitFocus();
  };

  const onHoverMove = (node, x, y) => {
    if (selectedLane) return;
    setHoverPopover({ node, x, y });
  };
  const onHoverEnd = () => setHoverPopover(null);

  const onMetricClick = (node, metricId) => {
    closeMetrics();
    navigateHubMetric(node, metricId, { leaveHubToRoute, setAlerts, pick });
  };

  useEffect(() => {
    if (!selectedLane) return;
    const onKey = (e) => { if (e.key === "Escape") closeMetrics(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedLane]);

  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (selectedLane) return;

      if (e.key >= "1" && e.key <= "9") {
        const ring = parseInt(e.key, 10) - 1;
        const node = ringNodes.find((n) => n.ring === ring);
        if (node) {
          e.preventDefault();
          setLaneHighlight(node.id);
          setHover(node.id);
        }
        return;
      }
      if (e.key === "Enter" && laneHighlight) {
        const node = hubNodes.find((n) => n.id === laneHighlight);
        if (node) {
          e.preventDefault();
          selectLane(node);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedLane, ringNodes, hubNodes, laneHighlight]);

  return (
    <div
      className={"home-hub" + (selectedLane ? " metrics-open" : "") + (orbitFocusId ? " lane-focus" : "")}
      style={{
        "--hub-pad-top": HUB_TOP_CHROME + "px",
        "--hub-pad-bottom": HUB_BOTTOM_CHROME + "px",
      }}
    >
      <div className="home-hub-grain" />
      <div className="home-hub-glow" />
      <div className="home-hub-glow home-hub-glow-2" />

      <aside className="home-hub-left-rail" aria-label="Hub summary">
        <header className="home-hub-header">
        <div className="home-hub-header-brand">
          {window.OrbitLogo ? <window.OrbitLogo className="home-hub-logo" size={44} /> : <div className="home-hub-logo" />}
          <div className="home-hub-header-text">
            <h1 className="home-hub-title">Orbit</h1>
            <p className="home-hub-prompt">Marketing → Renewals · clockwise funnel</p>
            {storyline && <p className="home-hub-storyline">{storyline}</p>}
          </div>
        </div>
        </header>
        <div className={"home-hub-period-bar" + (periodExpanded ? " is-expanded" : "")}>
          <button
            type="button"
            className="home-hub-period-collapse-btn"
            aria-expanded={periodExpanded}
            aria-controls="home-hub-period-panel"
            onClick={() => setPeriodExpanded((v) => !v)}
          >
            <span className="home-hub-period-collapse-label">Period</span>
            <span className="home-hub-period-collapse-value">{periodMeta.span}</span>
          </button>
          <div id="home-hub-period-panel" className="home-hub-period-panel">
            <HubPeriodSelector period={period} onChange={onPeriodChange} />
          </div>
        </div>
        {snap?.pulse && (
          <HubPulseRail
            pulse={snap.pulse}
            focusLaneId={laneHighlight}
            onFocusLane={setLaneHighlight}
          />
        )}
      </aside>

      {!selectedLane && (
        <>
          <HubWatchSidebar
            items={watchCallouts}
            hover={hover}
            onGo={goCallout}
            onHover={setHover}
            onLaneFocus={setLaneHighlight}
          />
          <HubWatchMobile
            items={watchCallouts}
            hover={hover}
            onGo={goCallout}
            onHover={setHover}
            onLaneFocus={setLaneHighlight}
          />
        </>
      )}

      {!selectedLane && hoverPopover && snap && (
        <HubHoverPopover
          node={hoverPopover.node}
          snap={snap}
          x={hoverPopover.x}
          y={hoverPopover.y}
        />
      )}

      {selectedLane && (
        <div className="home-hub-backdrop" onClick={closeMetrics} aria-hidden="true" />
      )}

      {selectedLane && snap && (
        <HubMetricsSidebar
          node={selectedLane}
          snap={snap}
          onClose={closeMetrics}
          onOpenLane={pick}
          onMetricClick={onMetricClick}
        />
      )}

      <div className="home-hub-stage">
        <div className="home-hub-canvas-wrap">
          {selectedLane && (
            <div
              className="home-hub-veil"
              aria-hidden="true"
              onClick={closeMetrics}
            />
          )}
          <main className="home-hub-canvas">
          <div
            className="home-hub-orbit"
            style={{
              "--orbit-cy-shift": ORBIT_CY_SHIFT + "px",
              "--orbit-rx": orbitSize.rx + "px",
              "--orbit-ry": orbitSize.ry + "px",
              "--card-w": orbitSize.cardW + "px",
              "--card-h": orbitSize.cardH + "px",
              width: orbitSize.boxW + "px",
              height: orbitSize.boxH + "px",
            }}
          >
          <HubFunnelArrows nodes={ringNodes} boxW={orbitSize.boxW} boxH={orbitSize.boxH} rx={orbitSize.rx} ry={orbitSize.ry} />
          <div className="home-hub-orbit-ring" aria-hidden="true" />
          <HubCenterNucleus
            ringNodes={ringNodes}
            hover={hover}
            laneHighlight={laneHighlight}
            watchCallouts={watchCallouts}
          />

          {ringNodes.map((node) => {
            const pos = slotPosition(node.ring, orbitSize.rx, orbitSize.ry, orbitSize.boxW, orbitSize.boxH);
            const dimmed = orbitFocusId && orbitFocusId !== node.id;
            const focused = orbitFocusId === node.id;
            return (
              <div
                key={node.id}
                className={"home-hub-orbit-slot" + (dimmed ? " is-dimmed" : "") + (focused ? " is-focused" : "")}
                style={{
                  left: pos.left,
                  top: pos.top,
                  "--funnel-step": node.ring + 1,
                }}
              >
                <HubCard
                  node={node}
                  onOpen={pick}
                  selected={selectedLane?.id === node.id}
                  hover={hover}
                  setHover={setHover}
                  onSelect={selectLane}
                  snap={snap}
                  metricsOpen={!!selectedLane}
                  onHoverMove={onHoverMove}
                  onHoverEnd={onHoverEnd}
                  healthTone={hubLaneHealth(node.id, snap)}
                  isHot={!selectedLane && hotLaneId === node.id}
                  gongBadge={
                    node.id === "activity" &&
                    snap?.period?.isFuture &&
                    !!snap?.gongPlan
                  }
                />
              </div>
            );
          })}
          </div>
      </main>
        </div>
      </div>

      <footer className="home-hub-footer home-hub-footer-corner">
        <p className="home-hub-foot-hint">Keys 1–9, 0 · Enter metrics · hover for peek · click lane for drawer</p>
        <div className="home-hub-foot-actions">
        <HubFunnelNavButton
          active
          label="Overview"
          title="Funnel overview — all lanes at a glance"
          onClick={() => {
            closeMetrics();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          />
          <button type="button" className="home-hub-foot-btn primary" onClick={() => leaveHubToRoute("dash")}>
            Open full dashboard
          </button>
          <label className="home-hub-pref">
            <input
              type="checkbox"
              checked={preferDash}
              onChange={() => {
                const next = !preferDash;
                setPreferDash(next);
                setHomeStartPreference(next ? "dash" : "home");
              }}
            />
            Start on dashboard next time
          </label>
        </div>
      </footer>
    </div>
  );
}

function HomeHubOverlay() {
  const { hubOpen, hubExiting, closeHubOverlay } = window.useApp();
  if (!hubOpen && !hubExiting) return null;

  return (
    <div className={"home-hub-overlay" + (hubExiting ? " is-exiting" : " is-open")}
      role="dialog"
      aria-modal="true"
      aria-label="Funnel overview"
    >
      <div
        className="home-hub-overlay-scrim"
        onClick={closeHubOverlay}
        aria-hidden="true"
      />
      <div className="home-hub-overlay-panel">
        <HomeHubPage />
      </div>
    </div>
  );
}

function HomeHubFunnelFab() {
  const { hubOpen, openHubOverlay, closeHubOverlay, scope } = window.useApp();
  const roleId = scope?.roleId || (window.getRoleId ? window.getRoleId() : "all");
  if (!window.HubFunnelNavButton) return null;
  if (window.isTabAllowed && !window.isTabAllowed("home", roleId)) return null;

  return (
    <div className="home-hub-fab-dock">
      <HubFunnelNavButton
        className="home-hub-funnel-fab"
        active={hubOpen}
        label={false}
        title={hubOpen ? "Close funnel overview" : "Back to the funnel"}
        onClick={() => (hubOpen ? closeHubOverlay() : openHubOverlay())}
      />
    </div>
  );
}

Object.assign(window, {
  HomeHubPage,
  HomeHubOverlay,
  HomeHubFunnelFab,
  HubFunnelNavButton,
  getDefaultAppRoute,
  setHomeStartPreference,
  applyHubMetricFocus,
  applyHubAlertsFocus,
  syncHubUrl,
  readHubLaneFromUrl,
  readHubPeriod,
  saveHubPeriod,
  hubPeriodMeta,
  HubPeriodSelector,
  HUB_INTENTS,
});
