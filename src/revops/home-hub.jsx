/* =========================================================================
   HOME HUB — circular intent orbit (10 lanes + center hub)
   ========================================================================= */

const { useState, useEffect, useMemo, useRef } = React;

const HUB_STORAGE_KEY = "rcr_home_start";
const HUB_LAST_LANE_KEY = "rcr_hub_last_lane";
const HUB_PERIOD_KEY = "rcr_hub_period";
/** Demo calendar anchor — Q2 2026 (Apr–Jun) */
const HUB_ANCHOR_YEAR = 2026;

const HUB_PERIOD_WHEN = [
  { id: "prior", label: "Prior" },
  { id: "current", label: "Current" },
  { id: "next", label: "Next" },
  { id: "ahead2", label: "+2" },
];

const HUB_PERIOD_GRAIN = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "quarter", label: "Quarter" },
  { id: "year", label: "Year" },
];

/** Pace lens: what we compare execution against (replaces explicit calendar year picker). */
const HUB_PERIOD_COMPARE = [
  { id: "prior", label: "Prior window" },
  { id: "forward", label: "Forward plan" },
];

const HUB_PERIOD_YEARS = [2025, 2026, 2027];
const HUB_GRR_TARGET = 0.92;
const HUB_NRR_TARGET = 1.05;
const HUB_WATCH_MAX = 6;
const HUB_WATCH_DONE_KEY = "rcr_hub_watch_done";
const HUB_METRICS_HINT_KEY = "rcr_hub_metrics_hint_seen";
const HUB_ORBIT_ARC_TITLE_ID = "home-hub-orbit-arc-title";

/** Orbit “Mass manage” — reminder triggers for Teams / email nudges (demo UI; payload ready for automation). */
const HUB_MASS_REMINDER_TRIGGERS = [
  {
    id: "forecast_miss",
    cat: "Forecast",
    label: "Missed forecast commit",
    desc: "Rep or team has not submitted a period forecast vs the leadership snapshot window.",
  },
  {
    id: "close_date_past_due",
    cat: "Deals",
    label: "Past-due close dates",
    desc: "Open pipeline with close date in the past and no Closed Won / Lost outcome.",
  },
  {
    id: "quarter_slip_risk",
    cat: "Deals",
    label: "At risk of slipping the quarter",
    desc: "Velocity, stage age, or coverage signals suggest the deal will not land before period end.",
  },
  {
    id: "activity_no_progress",
    cat: "Deals",
    label: "Activity without forward motion",
    desc: "Recent calls or emails logged but stage, MEDDPICC, or next step has not moved in several days.",
  },
  {
    id: "no_next_meeting",
    cat: "Deals",
    label: "No upcoming meeting on open opps",
    desc: "Qualified+ deals with ACV above threshold and no future meeting in the next two weeks.",
  },
  {
    id: "meddpicc_gaps",
    cat: "Deals",
    label: "Enterprise deals missing key MEDDPP fields",
    desc: "Champion, economic buyer, or decision process not confirmed late in stage.",
  },
  {
    id: "icp_engagement_drop",
    cat: "Accounts",
    label: "ICP‑1 engagement cooling",
    desc: "Strategic / ICP‑1 accounts with meeting volume or product usage trending down vs prior period.",
  },
  {
    id: "tier_a_at_risk",
    cat: "Accounts",
    label: "Tier‑A health deterioration",
    desc: "Key accounts with declining health score, NPS, or sponsor churn risk.",
  },
  {
    id: "renewal_no_plan",
    cat: "Renewals",
    label: "Renewal window without a plan",
    desc: "Contracts renewing in 90 days missing renewal plan, exec sponsor, or forecast category.",
  },
  {
    id: "pipeline_coverage_gap",
    cat: "Coverage",
    label: "Team below pipeline coverage target",
    desc: "Rolling coverage vs quota or forecast gap for the active segment or pod.",
  },
  {
    id: "inbound_sla_miss",
    cat: "Inbound",
    label: "Inbound SLA breaches",
    desc: "SQLs or high-intent leads not contacted inside the agreed response window.",
  },
  {
    id: "competitive_signal_unactioned",
    cat: "Intelligence",
    label: "Competitive mentions without a plan",
    desc: "Gong/email competitor spikes with no battlecard or deal-room follow-up logged.",
  },
];

const HUB_MASS_TRIGGER_IDS = HUB_MASS_REMINDER_TRIGGERS.map((t) => t.id);

/** Demo estimate — open opps + team flags that would fan out on Mass manage (not watch-card count). */
function estimateHubMassNudgeCount(snap) {
  try {
    const RD = window.RD;
    if (!RD) return { total: 24, deals: 18, team: 6 };

    const open = RD.DEALS.filter((d) => !d.stage.startsWith("Closed"));
    const dealIds = new Set();

    for (const d of open) {
      let hit = false;
      if (d.closeOffset < 0) hit = true;
      if (d.slippedQ || (d.closeOffset > 28 && d.stageAge > 22)) hit = true;
      if (d.stageAge > 32 || (typeof window.isStalledDeal === "function" && window.isStalledDeal(d))) hit = true;
      if (d.stageAge > 12 && d.lastActivity > 9) hit = true;
      if (d.amount >= 120000 && d.meetings < 5 && d.closeOffset <= 21) hit = true;
      if (d.amount >= 200000 && d.multiThread < 3 && !["Discovery", "SQL"].includes(d.stage)) hit = true;
      if (d.competitor && d.riskScore >= 50) hit = true;
      if (d.forecast === "Commit" && d.riskScore >= 58) hit = true;
      if (d.riskScore >= 72) hit = true;
      if (hit) dealIds.add(d.id);
    }

    let team = 0;
    if (snap) {
      team += Math.min(6, snap.coldReps || 0);
      if (snap.pctTarget < 92) team += 2;
      team += Math.min(6, snap.renewAtRisk || 0);
      team += Math.min(4, snap.crit || 0);
      team += Math.min(3, Math.round((snap.warn || 0) / 2));
      if (snap.pctTarget < 88) team += 1;
      team += Math.min(5, Math.max(2, Math.round((snap.sql || 0) / 900)));
    }

    const deals = dealIds.size;
    const total = deals + team;
    return { total, deals, team };
  } catch (e) {
    return { total: 24, deals: 18, team: 6 };
  }
}

function loadHubWatchDone() {
  try {
    const raw = localStorage.getItem(HUB_WATCH_DONE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch (e) {
    return new Set();
  }
}

function saveHubWatchDone(set) {
  try { localStorage.setItem(HUB_WATCH_DONE_KEY, JSON.stringify([...set])); } catch (e) {}
}
/** Fixed rails — keep in sync with home-hub.css (--hub-left-rail-w / --hub-right-rail-w) */
const HUB_LEFT_RAIL = 284;
const HUB_RIGHT_RAIL = 220;
/** Min gap between orbit card AABB and rail edge (px) */
const HUB_ORBIT_SIDE_GUTTER = 24;
const ORBIT_LANES = 10;
/** Degrees between lanes; first lane at 12 o'clock */
const ORBIT_STEP = 360 / ORBIT_LANES;
/** Default card box — tuned with orbit AABB + hover scale slack; height fits wrapped action + Open row */
const HUB_CARD_W = 268;
const HUB_CARD_H = 432;
/** Min edge gap between orbit card AABBs (px); orbitCardsClear uses hover-inflated boxes — keep real gap on top of slack */
const HUB_ORBIT_GAP = 30;
/** Matches `.home-hub-card:hover` / `:focus-visible` transform — clearance uses inflated AABB */
const HUB_CARD_HOVER_SCALE = 1.045;
/** Fixed footer + safe area — keep in sync with .home-hub-footer-corner */
const HUB_FOOTER_RESERVE = 200;
/** Stage top inset — period lives in left rail, not fixed top-center */
const HUB_TOP_CHROME = 44;
const HUB_BOTTOM_CHROME = HUB_FOOTER_RESERVE;

/** Effective card size for collision (hover scale grows footprint from center) */
function hubCardClearanceDims(cardW, cardH) {
  return {
    w: cardW * HUB_CARD_HOVER_SCALE,
    h: cardH * HUB_CARD_HOVER_SCALE,
  };
}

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
  const { w: cw, h: ch } = hubCardClearanceDims(cardW, cardH);
  const rects = orbitCardRects(rx, ry, cw, ch, angles);
  for (let i = 0; i < ORBIT_LANES; i++) {
    for (let j = i + 1; j < ORBIT_LANES; j++) {
      if (orbitRectsOverlap(rects[i], rects[j], gap)) return false;
    }
  }
  return true;
}

function readAppDockReservePx() {
  if (typeof window === "undefined" || typeof document === "undefined") return 0;
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--app-dock-reserve").trim();
  const n = parseFloat(raw);
  if (Number.isFinite(n) && n > 0) return n;
  return 90;
}

/** Parse first px length from a CSS value (custom props may be min(...)) */
function parseCssPxLen(val, fallback) {
  const s = String(val || "").trim();
  const px = s.match(/([\d.]+)\s*px/i);
  if (px) return parseFloat(px[1]);
  return fallback;
}

/** Live rail widths from `.home-hub` so metrics-open / narrow breakpoints match CSS */
function readHubRailWidthsPx() {
  if (typeof document === "undefined") return { left: HUB_LEFT_RAIL, right: HUB_RIGHT_RAIL };
  const el = document.querySelector(".home-hub");
  if (!el) return { left: HUB_LEFT_RAIL, right: HUB_RIGHT_RAIL };
  const cs = getComputedStyle(el);
  const left = parseCssPxLen(cs.getPropertyValue("--hub-left-rail-w"), HUB_LEFT_RAIL);
  let right = parseCssPxLen(cs.getPropertyValue("--hub-right-rail-w"), NaN);
  if (!Number.isFinite(right) || right < 0) {
    right = el.classList.contains("metrics-open")
      ? Math.min(360, typeof window !== "undefined" ? window.innerWidth * 0.94 : 360)
      : HUB_RIGHT_RAIL;
  }
  return {
    left: Number.isFinite(left) && left >= 0 ? left : HUB_LEFT_RAIL,
    right,
  };
}

/** Max ellipse radii — room for clearance without chord-model overshoot */
function orbitViewportCaps(cardW, cardH) {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const dockReserve = readAppDockReservePx();
  const { left: railL, right: railR } = readHubRailWidthsPx();
  const centerW = vw - railL - railR;
  const shiftPad = Math.abs(ORBIT_CX_SHIFT) + HUB_ORBIT_SIDE_GUTTER;
  const { w: clearW, h: clearH } = hubCardClearanceDims(cardW, cardH);
  const fromVw = Math.floor((centerW - clearW - shiftPad * 2) / 2);
  /* Half card slack: full inflated height was double-counting vertical budget vs AABB centering */
  const fromVh = Math.floor(
    (vh - HUB_TOP_CHROME - HUB_BOTTOM_CHROME - dockReserve - clearH / 2) / 2,
  ) + 10;
  const maxCenterSpan = Math.max(0, centerW - clearW - HUB_ORBIT_SIDE_GUTTER * 2);
  return {
    maxRx: Math.max(220, Math.min(fromVw, Math.floor(maxCenterSpan / 2))),
    maxRy: Math.max(208, fromVh),
    maxCenterW: maxCenterSpan,
  };
}

/** Prefer near-circular (|rx - ry| small), then larger circle, then smaller total span. */
function clearingRadiiBetter(rx, ry, best) {
  if (!best) return true;
  const da = Math.abs(rx - ry);
  const db = Math.abs(best.rx - best.ry);
  if (da < db) return true;
  if (da > db) return false;
  const ca = rx === ry;
  const cb = best.rx === best.ry;
  if (ca && cb) return rx > best.rx;
  if (ca && !cb) return true;
  if (!ca && cb) return false;
  return rx + ry < best.rx + best.ry;
}

/** Smallest clearing pair within caps where all cards clear (AABB) */
const ORBIT_RX_SEARCH_LO = 176;
const ORBIT_RY_SEARCH_LO = 158;

function findMinClearingRadii(cardW, cardH, gap, angles, maxRx, maxRy) {
  let best = null;
  const rx0 = ORBIT_RX_SEARCH_LO;
  const ry0 = ORBIT_RY_SEARCH_LO;
  if (maxRx < ORBIT_RX_SEARCH_LO || maxRy < ORBIT_RY_SEARCH_LO) return null;
  for (let rx = rx0; rx <= maxRx; rx += 2) {
    for (let ry = ry0; ry <= maxRy; ry += 2) {
      if (!orbitCardsClear(rx, ry, cardW, cardH, gap, angles)) continue;
      if (clearingRadiiBetter(rx, ry, best)) best = { rx, ry };
    }
  }
  return best;
}

/** Fit orbit inside viewport — scale cards down only when full size cannot clear */
function resolveOrbitFit(cardW, cardH, gap, angles, caps) {
  const tryRadii = (w, h, g) => findMinClearingRadii(w, h, g, angles, caps.maxRx, caps.maxRy);

  const fullSize = tryRadii(cardW, cardH, gap);
  if (fullSize) {
    return { rx: fullSize.rx, ry: fullSize.ry, cardW, cardH };
  }

  let w = cardW;
  let h = cardH;
  for (let attempt = 0; attempt < 22; attempt++) {
    w = Math.max(176, Math.round(w * 0.93));
    h = Math.max(170, Math.round(h * 0.93));
    const fit = tryRadii(w, h, gap);
    if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
  }

  for (let g = gap - 2; g >= 4; g -= 2) {
    const fit = tryRadii(w, h, g);
    if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
  }

  for (let attempt = 0; attempt < 18; attempt++) {
    w = Math.max(168, Math.round(w * 0.94));
    h = Math.max(162, Math.round(h * 0.94));
    const fit = tryRadii(w, h, 4);
    if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    w = Math.max(152, Math.round(w * 0.92));
    h = Math.max(150, Math.round(h * 0.92));
    for (let g = 8; g >= 2; g -= 2) {
      const fit = tryRadii(w, h, g);
      if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
    }
  }

  // Widen radii search to caps (still require AABB clearance — never return uncapped max blindly)
  const relaxCaps = {
    ...caps,
    maxRx: Math.max(caps.maxRx, Math.floor(caps.maxRx * 1.08)),
    maxRy: Math.max(caps.maxRy, Math.floor(caps.maxRy * 1.08)),
  };
  const relaxedTry = (ww, hh, g) =>
    findMinClearingRadii(ww, hh, g, angles, relaxCaps.maxRx, relaxCaps.maxRy);
  for (let attempt = 0; attempt < 24; attempt++) {
    const fit = relaxedTry(w, h, 2);
    if (fit) return { rx: fit.rx, ry: fit.ry, cardW: w, cardH: h };
    w = Math.max(140, Math.round(w * 0.91));
    h = Math.max(138, Math.round(h * 0.91));
  }

  const last = relaxedTry(w, h, 2);
  if (last) return { rx: last.rx, ry: last.ry, cardW: w, cardH: h };

  // Guaranteed: tiny cards at max searched radii with minimal gap (10 lanes on a decagon always have a finite separating scale)
  const tinyW = 140;
  const tinyH = 132;
  const tinyFit = findMinClearingRadii(tinyW, tinyH, 2, angles, relaxCaps.maxRx, relaxCaps.maxRy)
    || findMinClearingRadii(tinyW, tinyH, 0, angles, relaxCaps.maxRx, relaxCaps.maxRy);
  if (tinyFit) return { rx: tinyFit.rx, ry: tinyFit.ry, cardW: tinyW, cardH: tinyH };

  const capRx = relaxCaps.maxRx + 60;
  const capRy = relaxCaps.maxRy + 60;
  for (let rx = 72; rx <= capRx; rx += 4) {
    for (let ry = 72; ry <= capRy; ry += 4) {
      if (orbitCardsClear(rx, ry, tinyW, tinyH, 0, angles)) {
        return { rx, ry, cardW: tinyW, cardH: tinyH };
      }
    }
  }
  return { rx: Math.min(160, capRx), ry: Math.min(160, capRy), cardW: 120, cardH: 124 };
}

/** If the viewport has slack, grow all ring cards uniformly (same w/h for every lane). */
function tryGrowOrbitFit(fit, gap, angles) {
  let cur = fit;
  for (let i = 0; i < 28; i++) {
    const nh = cur.cardH + 8;
    const nw = cur.cardW + 4;
    const caps = orbitViewportCaps(nw, nh);
    const next = resolveOrbitFit(nw, nh, gap, angles, caps);
    if (next.cardH < cur.cardH || next.cardW < cur.cardW) break;
    if (next.cardH < nh - 10) break;
    if (next.cardH <= cur.cardH && next.cardW <= cur.cardW) break;
    cur = next;
  }
  return cur;
}

/** Oval orbit — AABB clearance, capped to the visible canvas. */
function computeOrbitLayout() {
  const angles = Array.from({ length: ORBIT_LANES }, (_, i) => funnelPolarAngle(i));
  const boxPad = 44;
  const cardW = HUB_CARD_W;
  const cardH = HUB_CARD_H;
  const gap = HUB_ORBIT_GAP;
  const caps = orbitViewportCaps(cardW, cardH);
  const fit = tryGrowOrbitFit(resolveOrbitFit(cardW, cardH, gap, angles, caps), gap, angles);
  const capsPost = orbitViewportCaps(fit.cardW, fit.cardH);
  const orbitSpanW = fit.rx * 2 + fit.cardW;
  const boxW = Math.min(orbitSpanW + boxPad, (capsPost.maxCenterW || orbitSpanW) + boxPad);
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

/**
 * Clockwise spectrum on the orbit (12 o'clock →), anchored on Arc / hub cyan (#7dd3fc).
 * Cards, Arc sheet, popovers, and lane metrics use this so colors match ring order.
 */
const ORBIT_RING_ACCENTS = [
  "#a78bfa", // 0 Marketing
  "#c084fc", // 1 SDR activity
  "#e879f9", // 2 Pipeline gen
  "#818cf8", // 3 Deals
  "#7dd3fc", // 4 Forecast — Arc sky
  "#38bdf8", // 5 Closed won
  "#22d3ee", // 6 Coaching
  "#14b8a6", // 7 Capacity
  "#fb923c", // 8 Alerts
  "#ec4899", // 9 Renewals
];

function orbitRingAccent(ring) {
  const r = Number(ring);
  if (!Number.isFinite(r) || r < 0 || r >= ORBIT_RING_ACCENTS.length) return "#7dd3fc";
  return ORBIT_RING_ACCENTS[r];
}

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

/** Orbit center = geometric center of stage canvas (rails handled by outer padding) */
const ORBIT_CX_SHIFT = 0;
const ORBIT_CY_SHIFT = 0;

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

function defaultHubPeriod() {
  return { when: "current", grain: "quarter", year: HUB_ANCHOR_YEAR, compare: "prior" };
}

function migrateHubWhenId(w) {
  if (w === "last") return "prior";
  if (w === "future") return "next";
  return w;
}

function normalizeHubPeriod(raw) {
  const whenRaw = migrateHubWhenId(raw?.when);
  const when = HUB_PERIOD_WHEN.some((x) => x.id === whenRaw) ? whenRaw : "current";
  const grain = HUB_PERIOD_GRAIN.some((g) => g.id === raw?.grain) ? raw.grain : "quarter";
  const compare = raw?.compare === "forward" ? "forward" : "prior";
  return { when, grain, year: HUB_ANCHOR_YEAR, compare };
}

function parseHubPeriodParam(param) {
  if (!param || !param.includes("-")) return null;
  const parts = param.split("-");
  if (parts.length >= 4) {
    const compare = parts[parts.length - 1] === "forward" ? "forward" : "prior";
    const year = parseInt(parts[parts.length - 2], 10);
    const grain = parts[parts.length - 3];
    const when = migrateHubWhenId(parts.slice(0, parts.length - 3).join("-"));
    if (
      HUB_PERIOD_YEARS.includes(year) &&
      HUB_PERIOD_WHEN.some((w) => w.id === when) &&
      HUB_PERIOD_GRAIN.some((g) => g.id === grain)
    ) {
      return normalizeHubPeriod({ when, grain, year, compare });
    }
  }
  if (parts.length >= 3) {
    const year = parseInt(parts[parts.length - 1], 10);
    const grain = parts[parts.length - 2];
    const when = migrateHubWhenId(parts.slice(0, parts.length - 2).join("-"));
    if (
      HUB_PERIOD_YEARS.includes(year) &&
      HUB_PERIOD_WHEN.some((w) => w.id === when) &&
      HUB_PERIOD_GRAIN.some((g) => g.id === grain)
    ) {
      return normalizeHubPeriod({ when, grain, year, compare: "prior" });
    }
  }
  if (parts.length >= 2) {
    const [whenRaw, grain] = parts;
    const when = migrateHubWhenId(whenRaw);
    if (HUB_PERIOD_WHEN.some((w) => w.id === when) && HUB_PERIOD_GRAIN.some((g) => g.id === grain)) {
      return normalizeHubPeriod({ when, grain, year: HUB_ANCHOR_YEAR, compare: "prior" });
    }
  }
  return null;
}

function hubPeriodStorageKey(period) {
  const p = normalizeHubPeriod(period);
  return `${p.when}-${p.grain}-${p.year}-${p.compare}`;
}

function readHubPeriod() {
  try {
    const q = new URLSearchParams(window.location.search);
    const periodParam = q.get("period");
    const fromUrl = periodParam ? parseHubPeriodParam(periodParam) : null;
    if (fromUrl) return fromUrl;
    const when = q.get("when");
    const grain = q.get("grain");
    const year = parseInt(q.get("year"), 10);
    if (when && grain) {
      return normalizeHubPeriod({
        when,
        grain,
        year: Number.isFinite(year) ? year : HUB_ANCHOR_YEAR,
        compare: q.get("compare") === "forward" ? "forward" : "prior",
      });
    }
    const saved = localStorage.getItem(HUB_PERIOD_KEY);
    if (saved) {
      const p = JSON.parse(saved);
      if (p.when && p.grain) return normalizeHubPeriod(p);
    }
  } catch (e) {}
  return defaultHubPeriod();
}

function saveHubPeriod(period) {
  try { localStorage.setItem(HUB_PERIOD_KEY, JSON.stringify(normalizeHubPeriod(period))); } catch (e) {}
}

/** Human label + scale factors for synth period slicing */
function hubPeriodMeta(period) {
  const { when, grain, year, compare } = normalizeHubPeriod(period);
  const grainWord =
    grain === "week" ? "week" : grain === "month" ? "month" : grain === "year" ? "year" : "quarter";
  const whenPhrase =
    when === "prior"
      ? `Prior ${grainWord}`
      : when === "current"
        ? `This ${grainWord}`
        : when === "next"
          ? `Next ${grainWord}`
          : `${grainWord} +2`;
  const compareLabel = compare === "forward" ? "Forward plan" : "Prior window";
  const span = whenPhrase;
  const grainMult =
    grain === "week" ? 0.26 : grain === "month" ? 0.74 : grain === "year" ? 3.15 : 1;
  const whenMult =
    when === "prior" ? 0.88 : when === "next" ? 1.04 : when === "ahead2" ? 1.1 : 1;
  const yearDelta = year - HUB_ANCHOR_YEAR;
  const yearMult = yearDelta < 0 ? 0.9 : yearDelta > 0 ? 1.08 : 1;
  const targetMult =
    grain === "quarter" ? 1 : grain === "month" ? 1 / 3 : grain === "year" ? 4 : 1 / 13;
  const compareMult = compare === "forward" ? 1.05 : 0.97;
  const mult = grainMult * whenMult * yearMult * compareMult;
  const calendarQ = when === "prior" ? 1 : when === "current" ? 2 : when === "next" ? 3 : 4;
  const isPast = when === "prior";
  const isFuture = when === "next" || when === "ahead2";
  const isCurrent = when === "current";
  const bookHint = isFuture
    ? "forecast & playbook"
    : isPast
      ? "closed actuals"
      : compare === "forward"
        ? "live vs plan"
        : "live book";
  return {
    when,
    grain,
    year,
    compare,
    compareLabel,
    span,
    shortLabel: whenPhrase,
    calendarLabel: grain === "quarter" ? `Q${calendarQ} ${year}` : span,
    isFuture,
    isPast,
    isCurrent,
    mult,
    grainMult,
    whenMult,
    yearMult,
    targetMult,
    yearDelta,
    bookHint,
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
  else if (meta.grain === "year") steps = Math.round(weekly * 52 * (meta.isFuture ? 1.05 : 0.95));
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
        const p = normalizeHubPeriod(period);
        url.searchParams.set("period", hubPeriodStorageKey(p));
        url.searchParams.delete("when");
        url.searchParams.delete("grain");
        url.searchParams.delete("year");
        url.searchParams.delete("compare");
      }
    } else {
      url.searchParams.delete("hub");
      url.searchParams.delete("lane");
      url.searchParams.delete("period");
      url.searchParams.delete("when");
      url.searchParams.delete("grain");
      url.searchParams.delete("year");
      url.searchParams.delete("compare");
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

/** Quarter buckets for a timeframe (year shifts the book slice) */
function hubRenewalBucketsForPeriod(meta) {
  if (meta.grain !== "quarter") return null;
  const yd = meta.yearDelta ?? 0;
  if (meta.isPast) {
    if (yd < 0) return ["PAST"];
    if (yd > 0) return ["Q2"];
    return ["PAST", "Q1+1"];
  }
  if (meta.isFuture) {
    if (yd < 0) return ["Q2", "Q3"];
    if (yd > 0) return ["Q4", "Q1+1"];
    return ["Q3", "Q4"];
  }
  if (yd < 0) return ["PAST"];
  if (yd > 0) return ["Q3", "Q4"];
  return ["Q2"];
}

/** Offset window for week/month slices */
function hubRenewalOffsetWindow(meta) {
  const span = meta.grain === "week" ? 7 : meta.grain === "month" ? 30 : meta.grain === "year" ? 365 : 51;
  let base = meta.isPast ? -span : meta.isFuture ? span : 0;
  base += (meta.yearDelta ?? 0) * (meta.grain === "quarter" ? 90 : meta.grain === "month" ? 30 : 7);
  return { min: base, max: base + span };
}

function hubFilterRenewals(RD, meta) {
  const buckets = hubRenewalBucketsForPeriod(meta);
  if (buckets) {
    return RD.RENEWALS.filter((r) => buckets.includes(hubRenewalQuarterBucket(r.offset)));
  }
  const { min, max } = hubRenewalOffsetWindow(meta);
  return RD.RENEWALS.filter((r) => r.offset >= min && r.offset <= max);
}

/** GRR/NRR + book counts for the active timeframe */
function hubRenewalBookStats(RD, meta) {
  const book = hubFilterRenewals(RD, meta);
  const open = book.filter((r) => r.status !== "Closed");
  const closed = book.filter((r) => r.status === "Closed");
  const atRisk = open.filter((r) => r.churnSig > 65);
  const bookArr = book.reduce((s, r) => s + r.arr, 0);
  const openArr = open.reduce((s, r) => s + r.arr, 0);
  const closedArr = closed.reduce((s, r) => s + r.arr, 0);
  const renewPctArr = bookArr ? Math.round((closedArr / bookArr) * 100) : 0;
  const renewPctCnt = book.length ? Math.round((closed.length / book.length) * 100) : 0;
  const soonHorizon = meta.grain === "week" ? 14 : meta.grain === "month" ? 45 : meta.grain === "year" ? 180 : 90;
  const renewSoon = open.filter((r) => r.offset >= 0 && r.offset <= soonHorizon).length;
  const grrBase = 0.91 + (meta.isPast ? 0.02 : 0) - (meta.isFuture ? 0.015 : 0);
  const riskDrag = (atRisk.length / Math.max(1, open.length || book.length)) * 0.05;
  const grr = Math.max(0.82, Math.min(0.98, grrBase - riskDrag * meta.whenMult));
  const nrrBase = 1.08 - (meta.isPast ? 0.03 : 0) + (meta.isFuture ? 0.02 : 0);
  const nrr = Math.max(0.95, Math.min(1.15, nrrBase - riskDrag * 0.4));
  return {
    book,
    open,
    closed,
    atRisk,
    bookArr,
    openArr,
    closedArr,
    renewPctArr,
    renewPctCnt,
    renewSoon,
    grr,
    nrr,
    maxChurn: atRisk.length ? Math.max(...atRisk.map((r) => r.churnSig)) : 0,
    arrAtRisk: atRisk.reduce((s, r) => s + r.arr, 0),
    renewAtRisk: atRisk.length,
  };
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
  const grainDays = meta.grain === "week" ? 7 : meta.grain === "month" ? 30 : meta.grain === "year" ? 365 : totalDaysQ;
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
  } else if (meta.grain === "year") {
    daysIn = Math.min(365, daysInQ);
    daysLeft = Math.max(0, 365 - daysIn);
    totalDays = 365;
    pctThrough = Math.min(100, Math.round((daysIn / 365) * 100));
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

  const renew = hubRenewalBookStats(RD, meta);

  return {
    grain: meta.grain,
    quarterLabel: meta.calendarLabel || `Q2 ${meta.year}`,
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
    grr: renew.grr,
    nrr: renew.nrr,
    renewOpenCount: renew.open.length,
    renewOpenArr: renew.openArr,
    renewBookCount: renew.book.length,
    renewClosedCount: renew.closed.length,
    renewPctArr: renew.renewPctArr,
    renewPctCnt: renew.renewPctCnt,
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
    const m = meta.mult;
    const ps = (n) => hubScale(n, m);
    const pz = RD.problemZones || {};
    const open = RD.DEALS.filter(d => !d.stage.startsWith("Closed"));
    const commitDeals = open.filter(d => d.forecast === "Commit");
    const commitAmtRaw = commitDeals.reduce((s, d) => s + d.amount, 0);
    const topRisk = open.filter(d => d.riskScore >= 65).sort((a, b) => b.amount - a.amount)[0];
    const TARGET = Math.round(13_500_000 * meta.targetMult * meta.yearMult);
    const closedRaw = RD.DEALS.filter(d => d.stage === "Closed Won").reduce((s, d) => s + d.amount, 0);
    const closed = meta.isFuture
      ? hubScale(closedRaw, 0.12 * meta.yearMult)
      : hubScale(closedRaw, m * (meta.isPast ? 0.96 : 1));
    const commitAmt = hubScale(commitAmtRaw, meta.isFuture ? 1.08 * meta.whenMult : m);
    const callable = closed + commitAmt * 0.32;
    const pctTarget = TARGET ? Math.min(99, Math.round((callable / TARGET) * 100)) : 0;
    const stages = hubScale(new Set(open.map(d => d.stage)).size, meta.isFuture ? 1.02 : m);
    const ramped = RD.REPS.filter(r => r.ramped);
    const avgAttRaw = ramped.length
      ? ramped.reduce((s, r) => s + r.attainmentQ, 0) / ramped.length
      : 0;
    const avgAtt = meta.isFuture
      ? Math.min(0.99, avgAttRaw * 1.04)
      : meta.isPast
        ? avgAttRaw * 0.94
        : avgAttRaw * (0.98 + meta.grainMult * 0.04);
    const renewBook = hubRenewalBookStats(RD, meta);
    const maxChurn = renewBook.maxChurn;
    const sqlRaw = RD.CAMPAIGNS.reduce((s, c) => s + (c.sqls || 0), 0);
    const mqlRaw = RD.CAMPAIGNS.reduce((s, c) => s + (c.mqls || 0), 0);
    const pipeQtdRaw = RD.CAMPAIGNS.reduce((s, c) => s + (c.oppsAmt || 0), 0);
    const spendQtdRaw = RD.CAMPAIGNS.reduce((s, c) => s + (c.spend || 0), 0);
    const sql = ps(sqlRaw);
    const mql = ps(mqlRaw);
    const pipeQtd = ps(pipeQtdRaw);
    const spendQtd = ps(spendQtdRaw);
    const sqlPriorQ = hubScale(sqlRaw * 0.79, meta.isPast ? 1.05 : 0.88);
    const pipePriorQ = hubScale(pipeQtdRaw * 0.84, meta.isPast ? 1.05 : 0.88);
    const openCount = hubScale(open.length, meta.isFuture ? 1.05 : m);
    const openAmt = hubScale(open.reduce((s, d) => s + d.amount, 0), meta.isFuture ? 1.06 : m);
    const newPipe = ps((RD.stageBalance || []).reduce((s, st) => s + (st.added || 0), 0));
    const slippedPipe = ps((RD.stageBalance || []).reduce((s, st) => s + (st.slipped || 0), 0));
    const actMult = meta.grainMult * meta.whenMult * meta.yearMult * (meta.isPast ? 0.9 : meta.isFuture ? 1.02 : 1);
    const actNow = aggActivity(synthRepActivity(RD, actMult));
    const actLw = aggActivity(synthRepActivity(RD, actMult * 0.88));
    const actQtd = aggActivity(synthRepActivity(RD, actMult * (meta.grain === "quarter" ? 13 : meta.grain === "month" ? 4.2 : 1)));
    const gongConnected = hubIntegrationConnected("gong");
    const gongPlan = meta.isFuture ? hubGongExpectedSteps(period, actNow.totalActs) : null;
    const lowAttReps = hubScale(RD.REPS.filter((r) => r.ramped && r.attainmentQ < 0.55).length, m);
    const renewSoon = hubScale(renewBook.renewSoon, meta.isFuture ? 1.1 : m);
    const arrAtRisk = hubScale(renewBook.arrAtRisk, m);
    const renewAtRisk = hubScale(renewBook.renewAtRisk, m);
    const crit = hubScale(open.filter(d => d.riskScore >= 85).length, m);
    const warn = hubScale(open.filter(d => d.riskScore >= 60 && d.riskScore < 85).length, m);
    const stalled = hubScale(pz.stalled ?? 0, m);
    const coldReps = hubScale(pz.coldReps ?? 0, m);
    const churnRisk = hubScale(pz.churnRisk ?? renewBook.renewAtRisk, m);
    const commitCount = hubScale(
      commitDeals.length,
      meta.isFuture ? 1.04 : m,
    );
    const topPri = window.buildTeamPriorities
      ? (window.buildTeamPriorities(window.resolveScope ? window.resolveScope() : null)[0] || null)
      : null;
    const cap = window.hubTerritoryCapacitySnapshot
      ? window.hubTerritoryCapacitySnapshot(RD, meta)
      : null;

    return {
      commitAmt,
      commitCount,
      stalled,
      coldReps,
      churnRisk,
      topDeal: topRisk
        ? (topRisk.account || "Deal").split(" ")[0] + " · " + RD.fmtMoneyShort(hubScale(topRisk.amount, m))
        : "—",
      topPri: topPri ? `${topPri.pri || "P0"} · ${(topPri.title || "Act now").slice(0, 22)}` : "P0 · De-risk top deal",
      pctTarget,
      openCount,
      stages,
      avgAttPct: Math.round(avgAtt * 100),
      maxChurn,
      renewAtRisk,
      renewGrr: renewBook.grr,
      renewNrr: renewBook.nrr,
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
  const periodKey = useMemo(
    () => hubPeriodStorageKey(normalizeHubPeriod(period || defaultHubPeriod())),
    [period?.when, period?.grain, period?.year, period?.compare],
  );

  useEffect(() => {
    const refresh = () => setSnap(buildHubSnapshot(period));
    refresh();
    window.addEventListener("rcr-scoring-change", refresh);
    window.addEventListener("rcr-scope-change", refresh);
    return () => {
      window.removeEventListener("rcr-scoring-change", refresh);
      window.removeEventListener("rcr-scope-change", refresh);
    };
  }, [periodKey, period]);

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

function hubPeriodChipLabel(kind, item, variant) {
  if (variant !== "sheet") return item.label;
  if (kind === "when" && item.id === "ahead2") return "Plus 2";
  if (kind === "compare" && item.id === "forward") return "Forward plan";
  if (kind === "compare" && item.id === "prior") return "Prior window";
  return item.label;
}

function HubPeriodSelector({ period, onChange, variant = "rail" }) {
  const p = normalizeHubPeriod(period);
  const setWhen = (when) => onChange({ ...p, when });
  const setGrain = (grain) => onChange({ ...p, grain });
  const setCompare = (compare) => onChange({ ...p, compare });
  const meta = hubPeriodMeta(p);
  const isArc = variant === "arc";
  const isSheet = variant === "sheet";
  const compact = isArc || isSheet;

  return (
    <div
      className={
        "home-hub-period"
        + (isArc ? " home-hub-period--arc" : "")
        + (isSheet ? " home-hub-period--sheet" : "")
      }
      role="group"
      aria-label="Timeframe for orbit metrics"
      data-hub-period-sync="1"
      data-tour={isSheet ? "arc-period" : undefined}
    >
      {!compact && <p className="home-hub-period-heading">Timeframe</p>}
      <div className="home-hub-period-row">
        <span className="home-hub-period-axis-label">Period</span>
        <div className="home-hub-period-chips">
          {HUB_PERIOD_WHEN.map((w) => (
            <button
              key={w.id}
              type="button"
              className={"home-hub-period-chip" + (p.when === w.id ? " on" : "")}
              aria-pressed={p.when === w.id}
              aria-label={w.id === "ahead2" ? "Two periods ahead" : w.label}
              onClick={() => setWhen(w.id)}
            >
              {hubPeriodChipLabel("when", w, variant)}
            </button>
          ))}
        </div>
      </div>
      <div className="home-hub-period-row">
        <span className="home-hub-period-axis-label">Length</span>
        <div
          className="home-hub-period-chips home-hub-period-chips--length"
          role="group"
          aria-label="Window size"
        >
          {HUB_PERIOD_GRAIN.map((g) => (
            <button
              key={g.id}
              type="button"
              className={"home-hub-period-chip" + (p.grain === g.id ? " on" : "")}
              aria-pressed={p.grain === g.id}
              onClick={() => setGrain(g.id)}
            >
              {hubPeriodChipLabel("grain", g, variant)}
            </button>
          ))}
        </div>
      </div>
      <div className="home-hub-period-row is-pace">
        <span className="home-hub-period-axis-label">Pace</span>
        <div className="home-hub-period-chips home-hub-period-chips--pace">
          {HUB_PERIOD_COMPARE.map((c) => (
            <button
              key={c.id}
              type="button"
              className={"home-hub-period-chip" + (p.compare === c.id ? " on" : "")}
              aria-pressed={p.compare === c.id}
              onClick={() => setCompare(c.id)}
            >
              {hubPeriodChipLabel("compare", c, variant)}
            </button>
          ))}
        </div>
      </div>
      <p className="home-hub-period-caption">
        Viewing <strong>{meta.span}</strong>
        {" · "}
        <strong>{meta.compareLabel}</strong>
        {" · "}
        {meta.bookHint}
      </p>
    </div>
  );
}

function hubPulseRailTitle(grain) {
  if (grain === "week") return "Week pulse";
  if (grain === "month") return "Month pulse";
  if (grain === "year") return "Year pulse";
  return "Quarter pulse";
}

function HubPulseRail({ pulse, focusLaneId, onFocusLane }) {
  if (!pulse) return null;
  const span = pulse.periodLabel || "This quarter";
  const railTitle = hubPulseRailTitle(pulse.grain);
  const rows = [
    {
      id: "days-left",
      label: pulse.isFuture ? `${span} · starts in` : pulse.isPast ? `${span} · complete` : "Days left in period",
      pairLeft: pulse.isPast ? "Done" : String(pulse.daysLeft),
      pairRight: pulse.isPast ? `${pulse.pctThrough}%` : pulse.isFuture ? `${pulse.pctCallable}% pipe` : `${pulse.pctThrough}%`,
      detail: pulse.isFuture
        ? `${pulse.totalDays}-day window · ${pulse.quarterLabel}`
        : pulse.isPast
          ? pulse.quarterLabel
          : `Day ${pulse.daysIn} of ${pulse.totalDays}`,
    },
    {
      id: "pct-through",
      label: pulse.isFuture ? "Pipeline ahead" : "% through period",
      pairLeft: pulse.isFuture ? `${pulse.pctCallable}%` : `${pulse.pctThrough}%`,
      pairRight: pulse.isPast ? "0 left" : `${pulse.daysLeft} left`,
      detail: pulse.isFuture ? "Callable if commit holds" : pulse.quarterLabel,
      bar: pulse.isFuture ? pulse.pctCallable : pulse.pctThrough,
    },
    {
      id: "open-deals",
      label: "Open deals",
      pairLeft: pulse.openCount.toLocaleString(),
      pairRight: pulse.fmt(pulse.openAmt),
      detail: span,
    },
    {
      id: "closed",
      label: pulse.isFuture ? "Closed won (proj.)" : `Closed won · ${span}`,
      pairLeft: pulse.fmt(pulse.closedWon),
      pairRight: `${pulse.pctBooked}% quota`,
      detail: `${pulse.fmt(pulse.target)} ${pulse.periodLabel || span} target`,
    },
    {
      id: "commit",
      label: "Commit",
      pairLeft: pulse.fmt(pulse.commitAmt),
      pairRight: `${pulse.commitCount} deal${pulse.commitCount === 1 ? "" : "s"}`,
      detail: `${pulse.fmt(pulse.target)} target`,
    },
    {
      id: "renew-open",
      label: `Renewals open · ${pulse.quarterLabel || span}`,
      pairLeft: String(pulse.renewOpenCount),
      pairRight: `${pulse.fmt(pulse.renewOpenArr)} ARR`,
      detail: "Open renewal accounts · ARR",
    },
    hubRenewalPulseRow(pulse),
  ];

  return (
    <aside className="home-hub-pulse-rail" aria-label={railTitle}>
      <h2 className="home-hub-pulse-title">{railTitle}</h2>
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
                  <span
                    className="home-hub-pulse-v home-hub-pulse-v-pair"
                    aria-label={`${r.pairLeft}, ${r.pairRight}`}
                  >
                    <span className="home-hub-pulse-pair-a">{r.pairLeft}</span>
                    <span className="home-hub-pulse-pair-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="home-hub-pulse-pair-b">{r.pairRight}</span>
                  </span>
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
      const span = snap.period?.span || "This quarter";
      const sqlD = hubDeltaPct(snap.sql, snap.sqlPriorQ, "vs prior");
      const pipeD = hubDeltaPct(snap.pipeQtd, snap.pipePriorQ, "pipe");
      return [
        row("sql", `SQL · ${span}`, snap.sql.toLocaleString(), sqlD, sqlD.tone,
          hubPeriods(["Prior", span], [snap.sqlPriorQ, snap.sql])),
        row("mql", `MQL · ${span}`, snap.mql.toLocaleString(), null, "fl",
          hubPeriods(["Prior", span], [Math.round(snap.mql * 0.82), snap.mql])),
        row("pipe", `Pipe created · ${span}`, fmt(snap.pipeQtd), pipeD, pipeD.tone,
          hubPeriods(["Prior", span], [snap.pipePriorQ, snap.pipeQtd], (v) => fmt(v))),
        row("spend", `Spend · ${span}`, fmt(snap.spendQtd), null, "fl",
          hubPeriods(["Prior", span], [Math.round(snap.spendQtd * 0.86), snap.spendQtd], (v) => fmt(v))),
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
    case "renew": {
      const span = snap.period?.span || "This quarter";
      const p = snap.pulse;
      const grrPct = p ? Math.round(p.grr * 100) : Math.round((snap.renewGrr || 0.91) * 100);
      const nrrPct = p ? Math.round(p.nrr * 100) : Math.round((snap.renewNrr || 1.05) * 100);
      const grrTone = (p?.grr ?? snap.renewGrr ?? 0) >= HUB_GRR_TARGET ? "up" : "dn";
      const nrrTone = (p?.nrr ?? snap.renewNrr ?? 1) >= HUB_NRR_TARGET ? "up" : (p?.nrr ?? snap.renewNrr ?? 1) >= 1 ? "fl" : "dn";
      return [
        row("grr", `GRR · ${span}`, `${grrPct}%`, null, grrTone,
          hubPeriods(["Target", span], [92, grrPct], (v) => `${v}%`)),
        row("nrr", `NRR · ${span}`, `${nrrPct}%`, null, nrrTone,
          hubPeriods(["Target", span], [105, nrrPct], (v) => `${v}%`)),
        row("churn", "Max churn signal", String(snap.maxChurn), null, snap.maxChurn >= 70 ? "dn" : "fl",
          hubPeriods(["Prior", span], [Math.max(0, snap.maxChurn - 8), snap.maxChurn])),
        row("at-risk", "Accounts at risk", String(snap.renewAtRisk), null, snap.renewAtRisk ? "dn" : "up",
          hubPeriods(["Prior", span], [Math.max(0, snap.renewAtRisk - 2), snap.renewAtRisk])),
        row("arr-risk", "ARR at risk", fmt(snap.arrAtRisk), null, "dn",
          hubPeriods(["Prior", span], [Math.round(snap.arrAtRisk * 0.9), snap.arrAtRisk], (v) => fmt(v))),
        row("renew-soon", `Renewals due · ${span}`, String(snap.renewSoon), null, "fl"),
      ];
    }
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
      style={{ left: pos.left, top: pos.top, "--accent": orbitRingAccent(node.ring) }}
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

/** Same metric rows as HubMetricsSidebar — single source via hubLaneMetrics */
function HubLaneMetricsRowList({ node, snap, onMetricClick, rowClassName }) {
  const rows = hubLaneMetrics(node.preview, snap) || [];
  if (!rows.length) {
    return <p className="home-hub-metrics-empty">No metrics for this lane yet.</p>;
  }
  const rowCls = "home-hub-metrics-row" + (rowClassName ? " " + rowClassName : "");
  return (
    <>
      {rows.map((r) => (
        <button
          key={r.id}
          type="button"
          className={rowCls}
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
    </>
  );
}

/** Orbit Arc sheet — up to 3 inline metric chips + optional ··· (opens lane drawer) */
function HubArcLaneRowSummary({ node, snap, onMetricClick, onOpenLane }) {
  const rows = snap ? hubLaneMetrics(node.preview, snap) : [];
  const summary = hubCardSummary(node.preview, snap);
  const chips = rows.slice(0, 3);
  const hasMore = rows.length > 3;

  return (
    <div className="home-hub-orbit-arc-metrics" role="group" aria-label={`${LANE_LABELS[node.id]} key metrics`}>
      {chips.map((r) => (
        <button
          key={r.id}
          type="button"
          className="home-hub-orbit-arc-metric-chip"
          onClick={() => onMetricClick(node, r.id)}
          title={`${r.label}: ${r.value}${r.delta ? ` · ${r.delta}` : ""}`}
        >
          <span className="home-hub-orbit-arc-metric-k">{r.label}</span>
          <span className="home-hub-orbit-arc-metric-v">{r.value}</span>
        </button>
      ))}
      {!chips.length && summary && (
        <button
          type="button"
          className="home-hub-orbit-arc-metric-chip is-solo"
          onClick={() => onOpenLane(node)}
          title={summary.label}
        >
          <span className="home-hub-orbit-arc-metric-v">{summary.value}</span>
          <span className="home-hub-orbit-arc-metric-k">{summary.label}</span>
        </button>
      )}
      {hasMore && (
        <button
          type="button"
          className="home-hub-orbit-arc-metric-more"
          onClick={() => onOpenLane(node)}
          aria-label={`All metrics for ${LANE_LABELS[node.id]}`}
          title="Full metrics for this lane"
        >
          ···
        </button>
      )}
    </div>
  );
}

function HubMetricsSidebar({ node, snap, onClose, onOpenLane, onMetricClick }) {
  return (
    <aside
      className="home-hub-right-rail home-hub-metrics-panel is-open"
      style={{ "--accent": orbitRingAccent(node.ring) }}
      role="dialog"
      aria-label={LANE_LABELS[node.id] + " metrics"}
    >
      <div className="home-hub-metrics-shell">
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
        <div className="home-hub-metrics-body">
          <div className="home-hub-metrics-rows">
            <HubLaneMetricsRowList node={node} snap={snap} onMetricClick={onMetricClick} />
          </div>
        </div>
        <div className="home-hub-metrics-foot">
          <button type="button" className="home-hub-metrics-open-lane" onClick={() => onOpenLane(node)}>
            Open {LANE_LABELS[node.id]} →
          </button>
        </div>
      </div>
    </aside>
  );
}

function hubFunnelFocusableSelector() {
  return 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
}

function hubFunnelFocusables(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(hubFunnelFocusableSelector())).filter(
    (el) => el.getClientRects().length > 0 && !el.hasAttribute("disabled"),
  );
}

function HubFunnelSheet({
  open,
  onClose,
  ringNodes,
  snap,
  onOpenLane,
  onMetricClick,
  highlightLaneId,
  period,
  onPeriodChange,
}) {
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);
  const lastFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = document.activeElement;
    const id = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(id);
      const prev = lastFocusRef.current;
      if (prev && typeof prev.focus === "function") {
        try { prev.focus(); } catch (e) {}
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const root = panelRef.current;
      if (!root) return;
      const active = document.activeElement;
      if (!root.contains(active)) return;
      const list = hubFunnelFocusables(root);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey) {
        if (active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const onFocusIn = (e) => {
      const root = panelRef.current;
      if (!root || root.contains(e.target)) return;
      const list = hubFunnelFocusables(root);
      if (!list.length) return;
      window.requestAnimationFrame(() => {
        if (!panelRef.current?.contains(document.activeElement)) {
          list[0].focus();
        }
      });
    };
    document.addEventListener("focusin", onFocusIn, true);
    return () => document.removeEventListener("focusin", onFocusIn, true);
  }, [open]);

  if (!open) return null;

  return (
    <div className="home-hub-funnel-sheet" role="presentation">
      <button
        type="button"
        className="home-hub-funnel-sheet-scrim"
        tabIndex={-1}
        onClick={onClose}
        aria-label="Close Orbit Arc"
      />
      <div
        ref={panelRef}
        className="home-hub-funnel-sheet-panel home-hub-orbit-arc-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={HUB_ORBIT_ARC_TITLE_ID}
      >
        <header className="home-hub-funnel-sheet-head home-hub-funnel-sheet-head--with-period">
          <div className="home-hub-funnel-sheet-head-inner">
            <div className="home-hub-funnel-sheet-head-text">
              <span className="home-hub-funnel-sheet-eyebrow">Clockwise funnel</span>
              <h2 id={HUB_ORBIT_ARC_TITLE_ID} className="home-hub-funnel-sheet-title">
                Orbit Arc
              </h2>
              <p className="home-hub-funnel-sheet-lede">
                Full-width rows in ring order — up to three key metrics per lane; ··· opens the full drawer.
              </p>
            </div>
            {period != null && typeof onPeriodChange === "function" ? (
              <div className="home-hub-funnel-sheet-head-period">
                <HubPeriodSelector variant="sheet" period={period} onChange={onPeriodChange} />
              </div>
            ) : null}
            <button
              ref={closeBtnRef}
              type="button"
              className="home-hub-funnel-sheet-close"
              onClick={onClose}
              aria-label="Close Orbit Arc"
            >
              ✕
            </button>
          </div>
        </header>
        <div
          className="home-hub-orbit-arc-rows"
          style={{ "--arc-row-count": ringNodes.length }}
        >
          {ringNodes.map((node) => (
            <section
              key={node.id}
              className={
                "home-hub-orbit-arc-row"
                + (highlightLaneId === node.id ? " is-orbit-highlight" : "")
              }
              style={{ "--accent": orbitRingAccent(node.ring) }}
              aria-labelledby={`home-hub-orbit-arc-sec-${node.id}`}
            >
              <span className="home-hub-orbit-arc-row-strip" aria-hidden="true" />
              <div className="home-hub-orbit-arc-row-main">
                <div className="home-hub-orbit-arc-row-titleline">
                  <span className="home-hub-orbit-arc-row-step" aria-hidden="true">
                    {node.ring + 1}
                  </span>
                  <h3 id={`home-hub-orbit-arc-sec-${node.id}`} className="home-hub-orbit-arc-row-title">
                    {LANE_LABELS[node.id]}
                  </h3>
                </div>
                <p className="home-hub-orbit-arc-row-intent" title={node.action}>
                  {node.action}
                </p>
              </div>
              <HubArcLaneRowSummary
                node={node}
                snap={snap}
                onMetricClick={onMetricClick}
                onOpenLane={onOpenLane}
              />
              <button
                type="button"
                className="home-hub-orbit-arc-row-open"
                onClick={() => onOpenLane(node)}
              >
                Open
              </button>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function hubCardSummary(type, snap) {
  const fmt = snap?.fmt || ((n) => "$" + Math.round(n / 1e6) + "M");
  const span = snap?.period?.span || "This quarter";
  switch (type) {
    case "demand":
      return snap
        ? {
            value: snap.sql.toLocaleString(),
            label: `${snap.mql.toLocaleString()} MQL · top of funnel · ${span}`,
          }
        : {
            value: "4,352",
            label: `2,180 MQL · top of funnel · ${span}`,
          };
    case "campaigns":
      return snap
        ? {
            value: snap.sql.toLocaleString(),
            label: `${fmt(snap.pipeQtd)} pipe created · ${span}`,
          }
        : {
            value: "4,352",
            label: `$18.2M pipe created · ${span}`,
          };
    case "activity": {
      const w = snap?.period?.span || "this week";
      if (snap?.period?.isFuture && snap.gongPlan) {
        const g = snap.gongPlan;
        return {
          value: g.steps.toLocaleString(),
          label: `${g.meetings.toLocaleString()} mtgs planned · Gong · ${w}`,
        };
      }
      const acts = snap ? snap.actWeekTotal.toLocaleString() : "2.4k";
      const mtgs = snap ? snap.actNow.meetings.toLocaleString() : "182";
      return {
        value: acts,
        label: `${mtgs} meetings · team motion · ${w}`,
      };
    }
    case "pipeline":
      return snap
        ? {
            value: String(snap.openCount),
            label: `${fmt(snap.openAmt)} open ACV`,
          }
        : {
            value: "48",
            label: "$42M open ACV",
          };
    case "forecast":
      return snap
        ? {
            value: `${snap.pctTarget}%`,
            label: `Coverage vs quota · ${span}`,
          }
        : {
            value: "78%",
            label: "Coverage vs quota · forecast lane",
          };
    case "warroom":
      return snap
        ? {
            value: fmt(snap.commitAmt),
            label: snap.pulse
              ? `${fmt(snap.pulse.closedWon)} closed won · ${span}`
              : `Commit · ${span}`,
          }
        : {
            value: "$11.4M",
            label: "$9.4M closed won · quarter",
          };
    case "coach":
      return snap
        ? {
            value: `${snap.avgAttPct}%`,
            label: `${snap.lowAttReps} reps below 55% · attainment`,
          }
        : {
            value: "72%",
            label: "0 reps below 55%",
          };
    case "capacity":
      return snap
        ? {
            value: `${snap.capacityAvgUtil}%`,
            label: snap.capacityOverloaded > 0
              ? `${snap.capacityOverloaded} hot territories · ${span}`
              : `${snap.capacityUndercap} open cap · ${span}`,
          }
        : {
            value: "94%",
            label: "2 hot territories · util",
          };
    case "renew": {
      const p = snap?.pulse;
      if (p) {
        const grrPct = Math.round(p.grr * 100);
        const nrrPct = Math.round(p.nrr * 100);
        return {
          value: `${grrPct}% GRR`,
          label: `NRR ${nrrPct}% · ${p.renewOpenCount} open · ${p.fmt(p.renewOpenArr)}`,
        };
      }
      return {
        value: `${Math.round((snap?.renewGrr || 0.88) * 100)}% GRR`,
        label: `NRR ${Math.round((snap?.renewNrr || 1.02) * 100)}% · churn signal`,
      };
    }
    case "alerts":
      return snap
        ? {
            value: `${snap.crit} critical`,
            label: `${snap.warn} warnings · deal risk`,
          }
        : {
            value: "3 critical",
            label: "12 warnings · deal risk",
          };
    case "pulse":
      return {
        value: `${snap ? snap.pctTarget : 78}%`,
        label: snap ? `${fmt(snap.commitAmt)} commit · ${span}` : "$11.4M commit · pace",
      };
    case "admin":
      return snap
        ? {
            value: `${snap.stalled} stalled`,
            label: `${snap.coldReps} cold reps · problem zones`,
          }
        : {
            value: "12 stalled",
            label: "3 cold reps · problem zones",
          };
    default:
      return { value: "—", label: "live data" };
  }
}

function HubFunnelNavButton({ className, onClick, active, label, title, tourAnchor }) {
  const dots = Array.from({ length: ORBIT_LANES }, (_, i) => i);
  return (
    <button
      type="button"
      className={"home-hub-orbit-btn" + (active ? " on" : "") + (className ? " " + className : "")}
      data-tour={tourAnchor || undefined}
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

function HubMassRemindersModal({ onClose, nudgeEstimate }) {
  const est = nudgeEstimate || { total: 0, deals: 0, team: 0 };
  const [triggersOn, setTriggersOn] = useState(() => new Set(HUB_MASS_TRIGGER_IDS));
  const [recipients, setRecipients] = useState({
    owner: true,
    sdr: true,
    manager: true,
  });
  const [channel, setChannel] = useState("teams");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleTrigger = (id) => {
    setTriggersOn((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllTriggers = () => setTriggersOn(new Set(HUB_MASS_TRIGGER_IDS));
  const clearTriggers = () => setTriggersOn(new Set());

  const toggleRecipient = (key) => {
    setRecipients((r) => ({ ...r, [key]: !r[key] }));
  };

  const grouped = useMemo(() => {
    const m = new Map();
    for (const t of HUB_MASS_REMINDER_TRIGGERS) {
      if (!m.has(t.cat)) m.set(t.cat, []);
      m.get(t.cat).push(t);
    }
    return [...m.entries()];
  }, []);

  const queueNudges = () => {
    const triggerIds = HUB_MASS_TRIGGER_IDS.filter((id) => triggersOn.has(id));
    if (triggerIds.length === 0) {
      window.dispatchEvent(
        new CustomEvent("rcr-toast", {
          detail: { text: "Select at least one trigger to include in the nudge run." },
        }),
      );
      return;
    }
    if (!recipients.owner && !recipients.sdr && !recipients.manager) {
      window.dispatchEvent(
        new CustomEvent("rcr-toast", {
          detail: { text: "Select who should be on the thread (owner, SDR, and/or manager)." },
        }),
      );
      return;
    }

    const payload = {
      kind: "hub_mass_reminders",
      version: 1,
      demo: true,
      channel,
      triggers: triggerIds.map((id) => {
        const t = HUB_MASS_REMINDER_TRIGGERS.find((x) => x.id === id);
        return { id, label: t?.label, category: t?.cat };
      }),
      thread: {
        includeAccountOwner: recipients.owner,
        includeSdrOrCoverage: recipients.sdr,
        includeDirectManager: recipients.manager,
        /** Real wiring: resolve owner / SDR / manager from CRM + Entra ID; CC optional exec sponsor. */
      },
      delivery: {
        teams: channel === "teams",
        email: channel === "email",
        /** Production: Microsoft Graph chatMessage / sendMail, or workflow engine webhook. */
      },
      queuedAt: new Date().toISOString(),
    };

    try {
      console.info("[hub-mass-reminders] queue payload", payload);
    } catch (e) {}

    window.dispatchEvent(
      new CustomEvent("rcr-toast", {
        detail: {
          text:
            channel === "teams"
              ? `Demo: queued Teams nudges for ${triggerIds.length} trigger(s) — see console for payload.`
              : `Demo: queued email nudges for ${triggerIds.length} trigger(s) — see console for payload.`,
        },
      }),
    );
    onClose();
  };

  return (
    <div className="home-hub-mass-modal-root" role="presentation">
      <button type="button" className="home-hub-mass-modal-scrim" aria-label="Dismiss" onClick={onClose} />
      <div
        className="home-hub-mass-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-hub-mass-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="home-hub-mass-modal-head">
          <div>
            <p className="home-hub-mass-modal-eyebrow">Orbit</p>
            <h2 id="home-hub-mass-modal-title" className="home-hub-mass-modal-title">
              Mass manage · team nudges
            </h2>
            <p className="home-hub-mass-modal-lede">
              First pass: clear <strong>Watch out</strong> cards one-by-one below. Then queue{" "}
              <strong>{est.total.toLocaleString()} team nudges</strong> ({est.deals.toLocaleString()} deal-level,{" "}
              {est.team.toLocaleString()} team/pod) — Teams or email with owners, SDR coverage, and managers on the thread.
            </p>
          </div>
          <button type="button" className="home-hub-mass-modal-x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="home-hub-mass-modal-toolbar">
          <button type="button" className="home-hub-mass-modal-btn" onClick={selectAllTriggers}>
            Select all triggers
          </button>
          <button type="button" className="home-hub-mass-modal-btn home-hub-mass-modal-btn-dim" onClick={clearTriggers}>
            Clear triggers
          </button>
          <span className="home-hub-mass-modal-count">{triggersOn.size} triggers on</span>
        </div>

        <div className="home-hub-mass-modal-body">
          <fieldset className="home-hub-mass-fieldset">
            <legend className="home-hub-mass-legend">Triggers to scan</legend>
            {grouped.map(([cat, rows]) => (
              <div key={cat} className="home-hub-mass-cat">
                <h3 className="home-hub-mass-cat-title">{cat}</h3>
                <ul className="home-hub-mass-cat-list">
                  {rows.map((t) => (
                    <li key={t.id} className={"home-hub-mass-row" + (triggersOn.has(t.id) ? " is-on" : "")}>
                      <label className="home-hub-mass-check">
                        <input type="checkbox" checked={triggersOn.has(t.id)} onChange={() => toggleTrigger(t.id)} />
                        <span className="home-hub-mass-check-text">
                          <span className="home-hub-mass-row-label">{t.label}</span>
                          <span className="home-hub-mass-row-desc">{t.desc}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </fieldset>

          <fieldset className="home-hub-mass-fieldset">
            <legend className="home-hub-mass-legend">Who is on the thread</legend>
            <ul className="home-hub-mass-inline-list">
              <li>
                <label className="home-hub-mass-inline">
                  <input type="checkbox" checked={recipients.owner} onChange={() => toggleRecipient("owner")} />
                  Deal / account owner
                </label>
              </li>
              <li>
                <label className="home-hub-mass-inline">
                  <input type="checkbox" checked={recipients.sdr} onChange={() => toggleRecipient("sdr")} />
                  SDR or coverage rep
                </label>
              </li>
              <li>
                <label className="home-hub-mass-inline">
                  <input type="checkbox" checked={recipients.manager} onChange={() => toggleRecipient("manager")} />
                  Direct manager
                </label>
              </li>
            </ul>
          </fieldset>

          <fieldset className="home-hub-mass-fieldset">
            <legend className="home-hub-mass-legend">Channel</legend>
            <div className="home-hub-mass-channel">
              <label className="home-hub-mass-radio">
                <input
                  type="radio"
                  name="hub-mass-channel"
                  checked={channel === "teams"}
                  onChange={() => setChannel("teams")}
                />
                Microsoft Teams
              </label>
              <label className="home-hub-mass-radio">
                <input
                  type="radio"
                  name="hub-mass-channel"
                  checked={channel === "email"}
                  onChange={() => setChannel("email")}
                />
                Email
              </label>
            </div>
            <p className="home-hub-mass-hint">
              Demo only: nothing is sent. Payload is logged for a future Graph / workflow hook (per match: resolve
              recipients, template body with deal/account deep links, manager CC).
            </p>
          </fieldset>
        </div>

        <div className="home-hub-mass-modal-foot">
          <button type="button" className="home-hub-mass-modal-primary" onClick={queueNudges}>
            Queue {est.total.toLocaleString()} team nudges
          </button>
          <span className="home-hub-mass-modal-foot-hint">Esc to close · selections reset next open</span>
        </div>
      </div>
    </div>
  );
}

function HubMassManageCta({ onClick, nudgeEstimate, watchCount, compact }) {
  const est = nudgeEstimate || { total: 0, deals: 0, team: 0 };
  const total = est.total || 0;
  const watchN = watchCount || 0;
  const sub =
    watchN > 0
      ? `${watchN} here · ${total.toLocaleString()} for team`
      : `${total.toLocaleString()} ready for team`;

  return (
    <button
      type="button"
      className={
        "home-hub-mass-remind-btn"
        + (compact ? " home-hub-mass-remind-btn--compact" : " home-hub-mass-remind-btn--hero")
      }
      onClick={onClick}
      data-tour="hub-mass-remind"
      aria-label={`Mass manage — ${total.toLocaleString()} team nudges ready. ${watchN > 0 ? watchN + " watch cards to clear one by one first." : ""}`}
      title={
        watchN > 0
          ? "Work Watch out cards first, then queue team nudges in bulk"
          : "Queue automated Teams or email nudges for the field"
      }
    >
      <span className="home-hub-mass-remind-count" aria-hidden="true">
        {total > 99 ? "99+" : total}
      </span>
      <span className="home-hub-mass-remind-copy">
        <span className="home-hub-mass-remind-title">Mass manage</span>
        <span className="home-hub-mass-remind-sub">{sub}</span>
      </span>
    </button>
  );
}

function HubWatchSidebar({ items, hover, onGo, onDismiss, onHover, onLaneFocus, onOpenMassReminders, nudgeEstimate }) {
  return (
    <aside className="home-hub-sidebar" aria-label="Areas to watch" data-tour="hub-watch-rail">
      <div className="home-hub-sidebar-head">
        <h2 className="home-hub-sidebar-title">Watch out</h2>
      </div>
      {typeof onOpenMassReminders === "function" && (
        <HubMassManageCta
          onClick={onOpenMassReminders}
          nudgeEstimate={nudgeEstimate}
          watchCount={items.length}
        />
      )}
      {items.length > 0 ? (
        <ul className="home-hub-sidebar-list">
          {items.map((item) => (
            <li key={item.intentId}>
              <div
                className={"home-hub-bubble home-hub-bubble-watch" + (hover === item.intentId ? " on" : "")}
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
                <button type="button" className="home-hub-bubble-main" onClick={() => onGo(item)}>
                  <span className="home-hub-bubble-lane">{item.laneLabel}</span>
                  <span className="home-hub-bubble-text">{item.text}</span>
                </button>
                <div className="home-hub-bubble-actions">
                  <button type="button" className="home-hub-bubble-act primary" onClick={() => onGo(item)}>
                    Act
                  </button>
                  {onDismiss && (
                    <button
                      type="button"
                      className="home-hub-bubble-act"
                      onClick={() => onDismiss(item)}
                      title="Dismiss for this session"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-hub-sidebar-empty">
          No watch flags — open Mass manage to queue team nudges in bulk.
        </p>
      )}
      {items.length > 0 && (
        <p className="home-hub-sidebar-hint">Act on each card one-by-one · Mass manage queues the rest for the team.</p>
      )}
    </aside>
  );
}

function HubWatchMobile({ items, hover, onGo, onDismiss, onHover, onLaneFocus, onOpenMassReminders, nudgeEstimate }) {
  return (
    <div className="home-hub-watch-mobile" aria-label="Areas to watch">
      <div className="home-hub-watch-mobile-head">
        <span className="home-hub-watch-mobile-label">Watch out</span>
      </div>
      {typeof onOpenMassReminders === "function" && (
        <HubMassManageCta
          compact
          onClick={onOpenMassReminders}
          nudgeEstimate={nudgeEstimate}
          watchCount={items.length}
        />
      )}
      {items.length > 0 &&
        items.map((item) => (
          <div
            key={item.intentId}
            className={"home-hub-bubble home-hub-bubble-watch" + (hover === item.intentId ? " on" : "")}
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
            <button type="button" className="home-hub-bubble-main" onClick={() => onGo(item)}>
              <span className="home-hub-bubble-lane">{item.laneLabel}</span>
              <span className="home-hub-bubble-text">{item.text}</span>
            </button>
            <div className="home-hub-bubble-actions">
              <button type="button" className="home-hub-bubble-act primary" onClick={() => onGo(item)}>
                Act
              </button>
              {onDismiss && (
                <button type="button" className="home-hub-bubble-act" onClick={() => onDismiss(item)}>
                  Done
                </button>
              )}
            </div>
          </div>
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
      style={{ "--accent": orbitRingAccent(node.ring) }}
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
      <div className="home-hub-card-stack">
        <div className="home-hub-card-body">
          <div className="home-hub-card-metric">
            <span className="home-hub-card-stat">{summary.value}</span>
            <span className="home-hub-card-stat-label" title={summary.label}>{summary.label}</span>
          </div>
        </div>
        <div className="home-hub-card-copy">
          <span className="home-hub-card-action">{node.action}</span>
        </div>
        <div className="home-hub-card-foot">
          <button
            type="button"
            className="home-hub-card-go"
            onClick={(e) => { e.stopPropagation(); onOpen(node); }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`Open ${LANE_LABELS[node.id]}`}
            title={metricsOpen ? "Open lane workspace" : "Open lane for details — metrics drawer"}
          >
            Open →
          </button>
        </div>
      </div>
    </div>
  );
}

function hubNucleusLine(text, max = 48) {
  if (!text) return "";
  const t = String(text).replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1) + "…";
}

/** Center hub — opens Orbit Arc (rebuilt control; keeps outer wrap for nucleus layout) */
function HubNucleusFunnelCta({ onOpenFunnelSheet, compact }) {
  return (
    <div className={"home-hub-nucleus-funnel-wrap" + (compact ? " is-compact" : "")}>
      <button
        type="button"
        className={"home-hub-arc-launch" + (compact ? " is-compact" : "")}
        onClick={onOpenFunnelSheet}
        aria-label="Open Orbit Arc — all lanes on one screen"
        title="All lanes · one screen"
      >
        <span className="home-hub-arc-launch-icon" aria-hidden="true">◎</span>
        <span className="home-hub-arc-launch-kicker" aria-hidden="true">Orbit</span>
        <span className="home-hub-arc-launch-name" aria-hidden="true">Arc</span>
      </button>
    </div>
  );
}

function HubCenterNucleus({
  ringNodes,
  laneHighlight,
  onOpenFunnelSheet,
  periodMeta,
  period,
  onPeriodChange,
}) {
  const laneCount = ringNodes?.length ?? ORBIT_LANES;
  /** Keyboard / explicit highlight only — hover keeps ring cards lit without swapping the hub center. */
  const focusId = laneHighlight || null;
  const focusNode = focusId ? ringNodes?.find((n) => n.id === focusId) : null;
  const focusLabel = focusNode ? LANE_LABELS[focusNode.id] : null;
  const timeframePill = (periodMeta && periodMeta.span) || "";
  const canEditPeriod = period != null && typeof onPeriodChange === "function";

  const ariaParts = [
    "Orbit funnel hub.",
    focusLabel
      ? `Highlighting ${focusLabel}. ${hubNucleusLine(focusNode?.outcome || focusNode?.action, 80)}`
      : `${laneCount} lanes on the ring.`,
    timeframePill ? `Timeframe ${timeframePill}.` : "",
    focusLabel ? "Enter for lane metrics or open Orbit Arc for all rows." : "Open Orbit Arc or ring cards to explore lanes.",
    canEditPeriod ? "Timeframe controls are in the arc stack below Orbit Arc." : "",
  ].filter(Boolean);

  const ticks = Array.from({ length: ORBIT_LANES }, (_, i) => {
    const deg = (-90 + i * ORBIT_STEP) * (Math.PI / 180);
    return {
      x: 100 + 88 * Math.cos(deg),
      y: 100 + 88 * Math.sin(deg),
      major: i === 0,
    };
  });

  const arcTimeframe =
    canEditPeriod ? (
      <HubPeriodSelector variant="arc" period={period} onChange={onPeriodChange} />
    ) : null;

  return (
    <div
      className={"home-hub-nucleus" + (focusLabel ? " is-focused" : "")}
      role="status"
      aria-label={ariaParts.join(" ")}
    >
      <svg className="home-hub-nucleus-svg home-hub-nucleus-svg-back" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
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
            <p className="home-hub-nucleus-outcome">{hubNucleusLine(focusNode.outcome || focusNode.action, 72)}</p>
            <div className="home-hub-nucleus-arc-stack" data-tour="timeframe-arc">
              <HubNucleusFunnelCta onOpenFunnelSheet={onOpenFunnelSheet} compact />
              {arcTimeframe}
            </div>
            <p className="home-hub-nucleus-hint">Enter lane · Orbit Arc for full funnel</p>
          </>
        ) : (
          <>
            <p className="home-hub-nucleus-title home-hub-nucleus-title-spine">Orbit Arc</p>
            <div className="home-hub-nucleus-arc-stack" data-tour="timeframe-arc">
              <div data-tour="hub-orbit">
                <HubNucleusFunnelCta onOpenFunnelSheet={onOpenFunnelSheet} compact />
              </div>
              {arcTimeframe}
            </div>
            <p className="home-hub-nucleus-hint">{laneCount} lanes clockwise · Orbit Arc</p>
          </>
        )}
      </div>
    </div>
  );
}


function HomeHubPage() {
  const { setRoute, setAlerts, scope, leaveHubToRoute, closeHubOverlay, hubOpen, openPopout } = window.useApp();
  const [hover, setHover] = useState(null);
  const [selectedLane, setSelectedLane] = useState(null);
  const [laneHighlight, setLaneHighlight] = useState(null);
  const [hoverPopover, setHoverPopover] = useState(null);
  const [watchDone, setWatchDone] = useState(() => loadHubWatchDone());
  const [metricsHintSeen, setMetricsHintSeen] = useState(() => {
    try { return localStorage.getItem(HUB_METRICS_HINT_KEY) === "1"; } catch (e) { return false; }
  });
  const [orbitSize, setOrbitSize] = useState(() => computeOrbitLayout());
  const [funnelSheetOpen, setFunnelSheetOpen] = useState(false);
  const [hubMassRemindersOpen, setHubMassRemindersOpen] = useState(false);
  const [preferDash, setPreferDash] = useState(() => {
    try { return localStorage.getItem(HUB_STORAGE_KEY) === "dash"; } catch (e) { return false; }
  });
  const [period, setPeriod] = useState(() => readHubPeriod());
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
    window.addEventListener("app-dock-reserve-sync", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("app-dock-reserve-sync", onResize);
    };
  }, [ringNodes.length, selectedLane?.id]);

  const watchCallouts = useMemo(() => buildHubWatchCallouts(snap, ringNodes), [snap, ringNodes]);
  const visibleWatch = useMemo(
    () => watchCallouts.filter((w) => !watchDone.has(w.intentId)),
    [watchCallouts, watchDone]
  );
  const massNudgeEstimate = useMemo(() => estimateHubMassNudgeCount(snap), [snap]);
  const hotLaneId = visibleWatch[0]?.intentId || watchCallouts[0]?.intentId || null;
  const orbitFocusId = laneHighlight || (!selectedLane && hover ? hover : null);

  useEffect(() => {
    if (!hubOpen) return;
    syncHubUrl(true, laneHighlight, period);
  }, [hubOpen, laneHighlight, period]);

  /** Neutral orbit on open — do not restore ?lane= from URL or prior session; close sheets when hub closes */
  useEffect(() => {
    if (hubOpen) {
      setLaneHighlight(null);
      setHover(null);
      setSelectedLane(null);
      setHoverPopover(null);
      setFunnelSheetOpen(false);
      setHubMassRemindersOpen(false);
      return;
    }
    setFunnelSheetOpen(false);
    setHubMassRemindersOpen(false);
  }, [hubOpen]);

  useEffect(() => {
    if (selectedLane) setHubMassRemindersOpen(false);
  }, [selectedLane]);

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
    if (item.intentId === "alerts" && window.alertSuggestedAction && window.RD?.ALERTS?.length) {
      const crit = window.RD.ALERTS.find((a) => a.sev === "CRIT") || window.RD.ALERTS[0];
      const suggested = window.alertSuggestedAction(crit, openPopout, setRoute, setAlerts);
      if (suggested) {
        suggested.action();
        return;
      }
    }
    const node = hubNodes.find(n => n.id === item.intentId);
    if (node) pick(node);
  };

  const dismissWatch = (item) => {
    setWatchDone((prev) => {
      const next = new Set(prev);
      next.add(item.intentId);
      saveHubWatchDone(next);
      return next;
    });
  };

  const selectLane = (node) => {
    setHoverPopover(null);
    setSelectedLane(node);
    setLaneHighlight(node.id);
    if (!metricsHintSeen) {
      setMetricsHintSeen(true);
      try { localStorage.setItem(HUB_METRICS_HINT_KEY, "1"); } catch (e) {}
    }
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

  const onHoverMove = () => {};
  const onHoverEnd = () => {};

  const onMetricClick = (node, metricId) => {
    closeMetrics();
    navigateHubMetric(node, metricId, { leaveHubToRoute, setAlerts, pick });
  };

  const onFunnelMetricClick = (node, metricId) => {
    setFunnelSheetOpen(false);
    onMetricClick(node, metricId);
  };

  const openLaneFromFunnel = (node) => {
    setFunnelSheetOpen(false);
    selectLane(node);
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
      if (hubMassRemindersOpen) return;

      if (funnelSheetOpen) {
        if (e.key >= "1" && e.key <= "9") {
          const ring = parseInt(e.key, 10) - 1;
          const node = ringNodes.find((n) => n.ring === ring);
          if (node) {
            e.preventDefault();
            setLaneHighlight(node.id);
            setHover(node.id);
          }
        } else if (e.key === "0") {
          const node = ringNodes.find((n) => n.ring === 9);
          if (node) {
            e.preventDefault();
            setLaneHighlight(node.id);
            setHover(node.id);
          }
        }
        return;
      }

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
      if (e.key === "0") {
        const node = ringNodes.find((n) => n.ring === 9);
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
  }, [selectedLane, funnelSheetOpen, hubMassRemindersOpen, ringNodes, hubNodes, laneHighlight]);

  return (
    <div
      className={
        "home-hub"
        + (selectedLane ? " metrics-open" : "")
        + (orbitFocusId ? " lane-focus" : "")
        + (!metricsHintSeen ? " hub-metrics-hint" : "")
      }
      style={{
        "--hub-pad-top": HUB_TOP_CHROME + "px",
        "--hub-pad-bottom": HUB_BOTTOM_CHROME + "px",
        "--hub-top-chrome": HUB_TOP_CHROME + "px",
        "--hub-bottom-chrome": HUB_BOTTOM_CHROME + "px",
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
          </div>
        </div>
        </header>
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
            items={visibleWatch}
            hover={hover}
            onGo={goCallout}
            onDismiss={dismissWatch}
            onHover={setHover}
            onLaneFocus={setLaneHighlight}
            onOpenMassReminders={() => setHubMassRemindersOpen(true)}
            nudgeEstimate={massNudgeEstimate}
          />
          <HubWatchMobile
            items={visibleWatch}
            hover={hover}
            onGo={goCallout}
            onDismiss={dismissWatch}
            onHover={setHover}
            onLaneFocus={setLaneHighlight}
            onOpenMassReminders={() => setHubMassRemindersOpen(true)}
            nudgeEstimate={massNudgeEstimate}
          />
        </>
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

      {funnelSheetOpen && (
        <HubFunnelSheet
          open={funnelSheetOpen}
          onClose={() => setFunnelSheetOpen(false)}
          ringNodes={ringNodes}
          snap={snap}
          onOpenLane={openLaneFromFunnel}
          onMetricClick={onFunnelMetricClick}
          highlightLaneId={laneHighlight || selectedLane?.id || null}
          period={period}
          onPeriodChange={onPeriodChange}
        />
      )}

      {hubMassRemindersOpen && (
        <HubMassRemindersModal
          onClose={() => setHubMassRemindersOpen(false)}
          nudgeEstimate={massNudgeEstimate}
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
            data-tour="hub-orbit"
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
            laneHighlight={laneHighlight}
            onOpenFunnelSheet={() => {
              setHubMassRemindersOpen(false);
              setFunnelSheetOpen(true);
            }}
            periodMeta={periodMeta}
            period={period}
            onPeriodChange={onPeriodChange}
          />

          {ringNodes.map((node, orbitIdx) => {
            const pos = slotPosition(node.ring, orbitSize.rx, orbitSize.ry, orbitSize.boxW, orbitSize.boxH);
            const dimmed = orbitFocusId && orbitFocusId !== node.id;
            const focused = orbitFocusId === node.id;
            return (
              <div
                key={node.id}
                data-tour={orbitIdx === 0 ? "hub-orbit-node" : undefined}
                className={"home-hub-orbit-slot" + (dimmed ? " is-dimmed" : "") + (focused ? " is-focused" : "")}
                style={{
                  left: pos.left,
                  top: pos.top,
                  zIndex: 2 + node.ring,
                  "--funnel-step": node.ring + 1,
                }}
              >
                <HubCard
                  node={node}
                  onOpen={selectLane}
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
        <p className="home-hub-foot-hint">Timeframe updates all lanes · Orbit Arc · Enter opens lane details</p>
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
            Dashboard →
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
  const { hubOpen, openHubOverlay, closeHubOverlay } = window.useApp();
  return (
    <div className="home-hub-fab-dock">
      <HubFunnelNavButton
        className="home-hub-funnel-fab"
        tourAnchor="hub-funnel"
        active={hubOpen}
        label="Orbit"
        title={hubOpen ? "Close Orbit funnel" : "Open Orbit — revenue funnel"}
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
  normalizeHubPeriod,
  hubPeriodStorageKey,
  HubPeriodSelector,
  HUB_ANCHOR_YEAR,
  HUB_INTENTS,
  orbitRingAccent,
  ORBIT_RING_ACCENTS,
});
