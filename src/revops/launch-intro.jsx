/* =========================================================================
   LAUNCH INTRO — cinematic first-run showcase (Apple / Google launch style)
   ========================================================================= */

const { useState, useEffect, useCallback, useRef } = React;

const LAUNCH_INTRO_KEY = "rcr_launch_intro_seen";
const LAUNCH_INTRO_VERSION = "15";

/** Keynote-style drill shells — one distinct treatment per drill (not a shared blue modal). */
const LAUNCH_DRILL_PRESENTATION = {
  "hub-days": "radial",
  "hub-lane-deal": "spotlight",
  "hub-lane-fcst": "radial",
  "hub-rail-when": "wipe",
  "hub-rail-span": "wipe",
  "launcher-intro": "morph",
  "launcher-ring": "morph",
  "launcher-go": "morph",
  "launcher-ask": "morph",
  "launcher-alerts": "morph",
  "launcher-guide": "morph",
  "pulse-commit": "sheet",
  "pulse-closing": "sheet",
  "pulse-stalled": "spotlight",
  "pulse-cold": "spotlight",
  "pulse-p0": "sheet",
  "pulse-p1": "sheet",
  "pulse-p2": "sheet",
  "scoring-stalled": "iso",
  "scoring-cold": "iso",
  "scoring-churn": "iso",
  "scoring-applied": "wipe",
  "deals-score": "stack",
  "deals-open": "stack",
  "alerts-count": "toast",
  "alerts-crit": "toast",
  "alerts-warn": "toast",
  "warroom-deal": "wipe",
  "warroom-coach": "iso",
  "warroom-cta": "wipe",
  "modes-trading": "flip",
  "modes-mission": "flip",
  "modes-paper": "flip",
};

function launchDrillPresentation(drillId) {
  return LAUNCH_DRILL_PRESENTATION[drillId] || "sheet";
}

/** Auto-play drill loop per vignette: metric → panel → close → … repeat until scene exit. */
const LAUNCH_DRILL_SCRIPTS = {
  hub: [
    { metricId: "nucleus", drillId: "hub-days", variant: "radial" },
    { metricId: "lane-deal", drillId: "hub-lane-deal", variant: "spotlight" },
  ],
  launchers: [
    { metricId: "pill-go", drillId: "launcher-go", variant: "morph" },
    { metricId: "alerts-pill", drillId: "launcher-alerts", variant: "morph" },
  ],
  pulse: [
    { metricId: "commit", drillId: "pulse-commit", variant: "sheet" },
    { metricId: "stalled", drillId: "pulse-stalled", variant: "spotlight" },
  ],
  scoring: [
    { metricId: "tag-stalled", drillId: "scoring-stalled", variant: "iso" },
  ],
  deals: [
    { metricId: "deal-score", drillId: "deals-score", variant: "stack" },
  ],
  alerts: [
    { metricId: "alert-crit", drillId: "alerts-crit", variant: "toast" },
  ],
  warroom: [
    { metricId: "war-deal", drillId: "warroom-deal", variant: "wipe" },
  ],
  modes: [
    { metricId: "mode-trading", drillId: "modes-trading", variant: "flip" },
  ],
};

/** Drill loop pacing (ms). Vignette scenes loop until Continue. */
const LAUNCH_DRILL_TIMING = {
  initialDelay: 3000,
  panelHold: 4000,
  betweenSteps: 1000,
  loopPause: 1000,
  reduced: {
    initialDelay: 2200,
    panelHold: 2800,
    betweenSteps: 750,
    loopPause: 800,
  },
};

const LAUNCH_SCENES = [
  {
    id: "open",
    eyebrow: "",
    headline: "",
    sub: "",
    duration: 4200,
    glow: "blue",
  },
  {
    id: "problem",
    eyebrow: "The challenge",
    headline: "Dashboards report.",
    sub: "Revenue teams need a command center where pacing, risk, and pull live on one ring — before the quarter slips.",
    duration: 5500,
    glow: "purple",
  },
  {
    id: "reveal",
    eyebrow: "Introducing",
    headline: "Orbit",
    sub: "Mission control for revenue operations.",
    duration: 5000,
    glow: "blue",
  },
  {
    id: "hub",
    eyebrow: "Orbit Arc",
    headline: "Ten lanes. One orbit.",
    sub: "Marketing through renewals on a single ring — Period / Length / Pace in the center, pulse on the left, watch list on the right.",
    duration: 6200,
    glow: "blue",
    vignette: "hub",
  },
  {
    id: "launchers",
    eyebrow: "Always within reach",
    headline: "One launcher row, not buried menus.",
    sub: "Bottom-left row — INTRO · funnel · ⌘ LAUNCH (Launchpad) · ASK · ALERTS · GUIDE — always within reach.",
    duration: 6500,
    glow: "purple",
    vignette: "launchers",
  },
  {
    id: "pulse",
    eyebrow: "Pulse",
    headline: "Critical first — then the rest.",
    sub: "Ranked actions with signed pacing context and one-click drill-down — scoped to your role.",
    duration: 6000,
    glow: "blue",
    vignette: "pulse",
  },
  {
    id: "scoring",
    eyebrow: "Scoring Engine",
    headline: "Nothing is a black box.",
    sub: "Configure problem zones, deal risk, AI weights, and grade bands. Apply once — the whole org recalibrates.",
    duration: 6000,
    glow: "purple",
    vignette: "scoring",
  },
  {
    id: "deals",
    eyebrow: "Deal intelligence",
    headline: "Every opportunity gets a play.",
    sub: "Multi-factor AI scores, transparent rationale, and recommended next steps on every deal card.",
    duration: 6000,
    glow: "blue",
    vignette: "deals",
  },
  {
    id: "alerts",
    eyebrow: "Smart alerts",
    headline: "Alerts that tell you why — and what to do.",
    sub: "Critical-first inbox with insight lines and action labels driven by your scoring rules.",
    duration: 5500,
    glow: "purple",
    vignette: "alerts",
  },
  {
    id: "warroom",
    eyebrow: "War Room",
    headline: "Run the forecast call like a mission.",
    sub: "Deal command view with coaching highlights, signal-adjusted valuation, and Claude-assisted plays.",
    duration: 5500,
    glow: "blue",
    vignette: "warroom",
  },
  {
    id: "modes",
    eyebrow: "Every audience",
    headline: "Trading floor to board deck.",
    sub: "Display modes from amber terminal to Paper print — same data, the right skin for the room.",
    duration: 5500,
    glow: "purple",
    vignette: "modes",
  },
  {
    id: "close",
    eyebrow: "Ready",
    headline: "Run the quarter like a mission.",
    sub: "Enter orbit from the center arc · launchers on the bottom-left — INTRO through GUIDE.",
    duration: 12000,
    glow: "blue",
    final: true,
  },
];

function shouldShowLaunchIntro() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("nointro") === "1") return false;
    if (params.get("intro") === "1") return true;
    if (localStorage.getItem(LAUNCH_INTRO_KEY) === LAUNCH_INTRO_VERSION) return false;
  } catch (e) {}
  return true;
}

function markLaunchIntroSeen() {
  try { localStorage.setItem(LAUNCH_INTRO_KEY, LAUNCH_INTRO_VERSION); } catch (e) {}
}

function resetLaunchIntro() {
  try { localStorage.removeItem(LAUNCH_INTRO_KEY); } catch (e) {}
}

const LAUNCH_DRILL_CONTENT = {
  "hub-days": {
    title: "Quarter clock",
    meta: "THIS QUARTER · ends Jun 30",
    rows: [
      ["Days left", "48"],
      ["Weeks in quarter", "6.9"],
      ["Commit coverage", "94%"],
    ],
    foot: "Nucleus pulse · updates daily at 6am",
  },
  "hub-lane-deal": {
    title: "DEAL lane · snapshot",
    meta: "Active pipeline · $24.8M",
    rows: [
      ["Open opps", "47"],
      ["Weighted", "$18.2M"],
      ["At-risk", "6"],
    ],
    foot: "Tap ring segment to open lane",
  },
  "hub-lane-fcst": {
    title: "FCST lane · snapshot",
    meta: "Forecast roll-up · Q2",
    rows: [
      ["Commit", "$11.4M"],
      ["Best case", "$14.1M"],
      ["Gap to plan", "$1.2M"],
    ],
  },
  "hub-rail-when": {
    title: "Time scope",
    meta: "WHEN · CURRENT",
    rows: [
      ["Period", "This quarter"],
      ["Compare", "vs prior quarter"],
      ["As-of", "Today 6:00am"],
    ],
  },
  "hub-rail-span": {
    title: "Span scope",
    meta: "SPAN · QUARTER",
    rows: [
      ["View", "Full funnel"],
      ["Drill", "Rep → team → org"],
      ["Export", "Board deck ready"],
    ],
  },
  "launcher-intro": {
    title: "▶ INTRO",
    meta: "Bottom-left · replay",
    rows: [
      ["Action", "Replay launch film"],
      ["Scenes", "12 scenes"],
      ["Shortcut", "Settings → Replay"],
    ],
  },
  "launcher-ring": {
    title: "◎ Funnel hub",
    meta: "Bottom-left · ring",
    rows: [
      ["Opens", "10-lane orbit"],
      ["Center", "Period nucleus"],
      ["Flags", "Watch rail"],
    ],
  },
  "launcher-go": {
    title: "⌘ LAUNCH",
    meta: "Bottom-left · Launchpad",
    rows: [
      ["Search", "Deals · accounts · reps"],
      ["Jump", "Any workspace tab"],
      ["Mass", "Manager check-in queue"],
    ],
  },
  "launcher-ask": {
    title: "✦ ASK",
    meta: "Bottom-right · Claude",
    rows: [
      ["Context", "Deal + team pulse"],
      ["Example", "Draft exec email"],
      ["Latency", "~3s typical"],
    ],
  },
  "launcher-alerts": {
    title: "! ALERTS",
    meta: "Bottom-right · inbox",
    rows: [
      ["Unread", "24"],
      ["Critical", "3"],
      ["Snoozed", "2"],
    ],
  },
  "launcher-guide": {
    title: "? GUIDE",
    meta: "Bottom-right · help",
    rows: [
      ["Topics", "Hub · Pulse · Scoring"],
      ["Search", "Full-text"],
      ["Updates", "Ship notes"],
    ],
  },
  "pulse-commit": {
    title: "Commit forecast",
    meta: "Q2 · team roll-up · $11.4M",
    rows: [
      ["M. Chen", "$3.2M"],
      ["J. Park", "$2.8M"],
      ["S. Okonkwo", "$2.4M"],
      ["Others (4)", "$3.0M"],
    ],
  },
  "pulse-closing": {
    title: "Closing in 7 days",
    meta: "8 opportunities",
    rows: [
      ["Vertex AI", "$840K · 4d"],
      ["Northwind", "$620K · 5d"],
      ["Helix Bio", "$410K · 6d"],
    ],
  },
  "pulse-stalled": {
    title: "Stalled deals",
    meta: "No activity ≥ 14d · 12",
    rows: [
      ["Nova Health", "18d quiet"],
      ["Summit Co", "21d quiet"],
      ["BlueArc", "16d quiet"],
    ],
  },
  "pulse-cold": {
    title: "Cold reps",
    meta: "Activity score < 55% · 3",
    rows: [
      ["T. Walsh", "48% · 2 deals"],
      ["R. Kim", "51% · 4 deals"],
      ["A. Foster", "42% · 1 deal"],
    ],
  },
  "pulse-p0": {
    title: "P0 · Atlas Logistics",
    meta: "Critical risk 91",
    rows: [
      ["Amount", "$1.2M"],
      ["Stage", "Negotiation"],
      ["Play", "Exec sync this week"],
    ],
  },
  "pulse-p1": {
    title: "P1 · Nova Health",
    meta: "Stalled · 18d quiet",
    rows: [
      ["Amount", "$680K"],
      ["Risk", "Stalled 74"],
      ["Play", "Re-engage champion"],
    ],
  },
  "pulse-p2": {
    title: "P2 · Vertex AI",
    meta: "Closes in 4d · 2 threads",
    rows: [
      ["Amount", "$840K"],
      ["Threads", "Legal + EB"],
      ["Play", "Confirm verbal"],
    ],
  },
  "scoring-stalled": {
    title: "Stalled threshold",
    meta: "Problem zone · Stalled ≥ 70",
    rows: [
      ["Signal", "Days since activity"],
      ["Weight", "35%"],
      ["Matches now", "12 deals"],
    ],
  },
  "scoring-cold": {
    title: "Cold rep threshold",
    meta: "Problem zone · Cold rep < 55%",
    rows: [
      ["Signal", "Rep activity score"],
      ["Weight", "20%"],
      ["Matches now", "3 reps"],
    ],
  },
  "scoring-churn": {
    title: "Churn threshold",
    meta: "Problem zone · Churn ≥ 75",
    rows: [
      ["Signal", "Renewal risk model"],
      ["Weight", "25%"],
      ["Matches now", "4 accounts"],
    ],
  },
  "scoring-applied": {
    title: "Apply scoring",
    meta: "Last run · 2m ago",
    rows: [
      ["Deals rescored", "14"],
      ["Alerts refreshed", "24"],
      ["Config", "v1 · org-wide"],
    ],
  },
  "deals-score": {
    title: "AI deal score · 42",
    meta: "Atlas Logistics · AT RISK",
    rows: [
      ["Multi-thread", "12 / 25"],
      ["Activity", "8 / 20"],
      ["Stage velocity", "6 / 20"],
      ["Champion", "9 / 20"],
    ],
    foot: "6 factors · cfg v1",
  },
  "deals-open": {
    title: "Deal command",
    meta: "Atlas Logistics · $1.2M",
    rows: [
      ["Owner", "M. Chen"],
      ["Close", "Jun 28"],
      ["Next", "Exec sync"],
    ],
  },
  "alerts-count": {
    title: "Alert inbox",
    meta: "24 total · sorted critical-first",
    rows: [
      ["Critical", "3"],
      ["Warning", "11"],
      ["Info", "10"],
    ],
  },
  "alerts-crit": {
    title: "CRIT · DE-RISK",
    meta: "Nova Health · risk 88",
    rows: [
      ["Insight", "Above critical threshold"],
      ["Action", "Escalate this week"],
      ["Owner", "J. Park"],
    ],
  },
  "alerts-warn": {
    title: "WARN · MULTI-THREAD",
    meta: "Vertex AI · $840K",
    rows: [
      ["Threads", "2 of 4 recommended"],
      ["Gap", "Legal + EB missing"],
      ["Action", "Add stakeholders"],
    ],
  },
  "warroom-deal": {
    title: "Forecast deal",
    meta: "Atlas · $1.2M Commit",
    rows: [
      ["Category", "Commit"],
      ["Probability", "72%"],
      ["Signal adj.", "-$180K"],
    ],
  },
  "warroom-coach": {
    title: "Coaching action",
    meta: "COACHING · ACTION",
    rows: [
      ["Gap", "No EB in thread"],
      ["Blocker", "Legal not engaged"],
      ["Play", "Add EB + legal before verbal"],
    ],
  },
  "warroom-cta": {
    title: "War room actions",
    meta: "Q forecast call",
    rows: [
      ["ASK Claude", "Draft exec summary"],
      ["Open deal", "Atlas Logistics"],
      ["Share", "Copy link to room"],
    ],
  },
  "modes-trading": {
    title: "TRADING mode",
    meta: "Dense terminal skin",
    rows: [
      ["Density", "Maximum tiles"],
      ["Colors", "Amber on black"],
      ["Use", "Floor / ops standup"],
    ],
  },
  "modes-mission": {
    title: "MISSION mode",
    meta: "Exec glass skin",
    rows: [
      ["Density", "Balanced"],
      ["Colors", "Blue glass"],
      ["Use", "Forecast call"],
    ],
  },
  "modes-paper": {
    title: "PAPER mode",
    meta: "Board-ready skin",
    rows: [
      ["Density", "Presentation"],
      ["Colors", "Print-friendly"],
      ["Use", "Board / investor"],
    ],
  },
};

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduced(mq.matches || document.body?.dataset?.reducedMotion === "on");
    };
    sync();
    mq.addEventListener("change", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.body, { attributes: true, attributeFilter: ["data-reduced-motion"] });
    return () => {
      mq.removeEventListener("change", sync);
      obs.disconnect();
    };
  }, []);
  return reduced;
}

function useLaunchIntroDrillSequence(vignette, sceneKey, reducedMotion) {
  const [openDrillId, setOpenDrillId] = useState(null);
  const [activeMetricId, setActiveMetricId] = useState(null);
  const [isAuto, setIsAuto] = useState(false);
  const timersRef = useRef([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const closeDrill = useCallback(() => {
    setOpenDrillId(null);
    setActiveMetricId(null);
    setIsAuto(false);
  }, []);

  const showDrill = useCallback((drillId, metricId, auto) => {
    setOpenDrillId(drillId);
    setActiveMetricId(metricId);
    setIsAuto(!!auto);
  }, []);

  useEffect(() => {
    clearTimers();
    closeDrill();
    if (!vignette) return undefined;

    const script = LAUNCH_DRILL_SCRIPTS[vignette];
    if (!script || !script.length) return undefined;

    const timing = reducedMotion ? LAUNCH_DRILL_TIMING.reduced : LAUNCH_DRILL_TIMING;
    let cancelled = false;
    let stepIndex = 0;

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    const runStep = () => {
      if (cancelled) return;
      const step = script[stepIndex];
      if (!step) return;

      showDrill(step.drillId, step.metricId, true);
      const holdMs = step.hold ?? timing.panelHold;

      schedule(() => {
        if (cancelled) return;
        closeDrill();

        schedule(() => {
          if (cancelled) return;
          stepIndex += 1;
          if (stepIndex >= script.length) {
            stepIndex = 0;
            schedule(runStep, timing.loopPause);
          } else {
            runStep();
          }
        }, timing.betweenSteps);
      }, holdMs);
    };

    schedule(runStep, timing.initialDelay);

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [vignette, sceneKey, reducedMotion, clearTimers, closeDrill, showDrill]);

  const openManual = useCallback((drillId, metricId) => {
    clearTimers();
    showDrill(drillId, metricId, false);
    const holdMs = reducedMotion ? 2200 : 2800;
    timersRef.current.push(setTimeout(closeDrill, holdMs));
  }, [clearTimers, showDrill, closeDrill, reducedMotion]);

  return { openDrillId, activeMetricId, isAuto, openManual, closeDrill, clearTimers };
}

function launchDrillMetricClass(metricId, activeId, extra) {
  return (
    "launch-drill-metric"
    + (extra ? " " + extra : "")
    + (activeId === metricId ? " is-drill-active" : "")
  );
}

function LaunchDrillMetric({ drillId, metricId, className, label, activeMetricId, onOpen, children, asButton, style }) {
  const cls = launchDrillMetricClass(metricId, activeMetricId, className);
  const isActive = activeMetricId === metricId;
  const ripple = isActive ? <span className="launch-drill-ripple" aria-hidden="true" /> : null;
  const open = (e) => {
    if (e) e.stopPropagation();
    if (onOpen) onOpen(drillId, metricId);
  };
  if (asButton) {
    return (
      <button type="button" className={cls + " launch-drill-trigger"} style={style} onClick={open} aria-label={label || "View details"}>
        {ripple}
        {children}
      </button>
    );
  }
  const onKey = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open(e);
    }
  };
  return (
    <div
      className={cls}
      style={style}
      data-metric-id={metricId}
      onClick={onOpen ? open : undefined}
      onKeyDown={onOpen ? onKey : undefined}
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={label}
    >
      {ripple}
      {children}
    </div>
  );
}

function useDrillMetricOrigin(hostRef, activeMetricId, drillId) {
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !drillId) {
      if (host) {
        host.style.removeProperty("--drill-ox");
        host.style.removeProperty("--drill-oy");
      }
      return undefined;
    }
    const metric = host.querySelector(
      '.launch-drill-metric.is-drill-active[data-metric-id="' + activeMetricId + '"]'
    ) || host.querySelector(".launch-drill-metric.is-drill-active");
    if (!metric) return undefined;
    const hostRect = host.getBoundingClientRect();
    const mRect = metric.getBoundingClientRect();
    const ox = ((mRect.left + mRect.width / 2 - hostRect.left) / hostRect.width) * 100;
    const oy = ((mRect.top + mRect.height / 2 - hostRect.top) / hostRect.height) * 100;
    host.style.setProperty("--drill-ox", ox.toFixed(2) + "%");
    host.style.setProperty("--drill-oy", oy.toFixed(2) + "%");
    return undefined;
  }, [hostRef, activeMetricId, drillId]);
}

function LaunchDrillIsoViz({ rows }) {
  const nums = rows.map((r) => parseFloat(String(r[1]).replace(/[^0-9.]/g, "")) || 0);
  const max = Math.max(...nums, 1);
  return (
    <div className="launch-drill-iso" aria-hidden="true">
      <svg className="launch-drill-iso-svg" viewBox="0 0 200 72" preserveAspectRatio="xMidYMid meet">
        {rows.slice(0, 4).map((row, i) => {
          const h = Math.max(8, (nums[i] / max) * 52);
          const x = 18 + i * 46;
          return (
            <g key={i} className="launch-drill-iso-bar" style={{ "--bar-i": i }}>
              <rect x={x} y={64 - h} width={28} height={h} rx="3" className="launch-drill-iso-face" />
              <polygon points={x + "," + (64 - h) + " " + (x + 28) + "," + (64 - h) + " " + (x + 34) + "," + (58 - h) + " " + (x + 6) + "," + (58 - h)} className="launch-drill-iso-top" />
              <polygon points={x + 28 + "," + (64 - h) + " " + (x + 34) + "," + (58 - h) + " " + (x + 34) + ",58 " + (x + 28) + ",64"} className="launch-drill-iso-side" />
            </g>
          );
        })}
      </svg>
      <div className="launch-drill-iso-labels">
        {rows.slice(0, 4).map((row, idx) => (<span key={idx}>{row[0]}</span>))}
      </div>
    </div>
  );
}

function LaunchDrillBody({ content, onClose, stagger }) {
  return (
    <>
      <div className="launch-drilldown-head">

        <div>
          <div id="launch-drill-title" className="launch-drilldown-title">{content.title}</div>
          {content.meta && <div className="launch-drilldown-meta">{content.meta}</div>}
        </div>
        <button type="button" className="launch-drilldown-close" onClick={onClose} aria-label="Close">×</button>
      </div>
      <table className="launch-drilldown-table">
        <tbody>
          {content.rows.map((row, i) => (
            <tr key={i} className={stagger ? "launch-drill-row-stagger" : undefined} style={stagger ? { "--row-i": i } : undefined}>
              <th scope="row">{row[0]}</th>
              <td>{row[1]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {content.foot && <p className="launch-drilldown-foot">{content.foot}</p>}
      <div className="launch-drilldown-actions">
        <button type="button" className="launch-drilldown-cta" onClick={onClose}>Open in Orbit →</button>
        <span className="launch-drilldown-example">Example · demo data</span>
      </div>
    </>
  );
}

function LaunchIntroDrilldown({ drillId, variant, scene, onClose, auto, reducedMotion }) {
  const panelRef = useRef(null);
  const content = drillId ? LAUNCH_DRILL_CONTENT[drillId] : null;
  const presentation = variant || launchDrillPresentation(drillId);

  useEffect(() => {
    if (!drillId || auto) return undefined;
    const prev = document.activeElement;
    const t = requestAnimationFrame(() => {
      const closeBtn = panelRef.current && panelRef.current.querySelector(".launch-drilldown-close");
      if (closeBtn) closeBtn.focus();
    });
    return () => { cancelAnimationFrame(t); if (prev && prev.focus) prev.focus(); };
  }, [drillId, auto, panelRef]);

  useEffect(() => {
    if (!drillId) return undefined;
    const trap = (e) => {
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", trap);
    return () => window.removeEventListener("keydown", trap);
  }, [drillId, panelRef]);

  if (!content) return null;

  const rootClass = "launch-drilldown-root launch-drill-v-" + presentation
    + (scene ? " launch-drill-scene-" + scene : "")
    + (auto ? " is-auto" : "")
    + (reducedMotion ? " is-reduced" : "");
  const backdrop = (
    <button type="button" className="launch-drilldown-backdrop" aria-label="Close details" tabIndex={auto ? -1 : 0} onClick={onClose} />
  );
  const showIso = presentation === "iso" || presentation === "wipe";

  if (presentation === "sheet") {
    return (
      <div className={rootClass} role="presentation">
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-sheet" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <div className="launch-drill-sheet-handle" aria-hidden="true" />
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  if (presentation === "stack") {
    return (
      <div className={rootClass} role="presentation">
        {backdrop}
        <div className="launch-drill-stack-stage">
          <div className="launch-drill-stack-card launch-drill-stack-card-3" aria-hidden="true" />
          <div className="launch-drill-stack-card launch-drill-stack-card-2" aria-hidden="true" />
          <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-stack-card launch-drill-stack-card-1" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
            <LaunchDrillBody content={content} onClose={onClose} stagger />
          </div>
        </div>
      </div>
    );
  }
  if (presentation === "radial") {
    return (
      <div className={rootClass} role="presentation">
        <div className="launch-drill-radial-mask" aria-hidden="true" />
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-radial-panel" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  if (presentation === "toast") {
    return (
      <div className={rootClass} role="presentation">
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-toast" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <div className="launch-drill-toast-stack-deco" aria-hidden="true"><span /><span /></div>
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
        {!auto && <button type="button" className="launch-drill-toast-dismiss" onClick={onClose} aria-label="Dismiss">Tap outside or Esc</button>}
      </div>
    );
  }
  if (presentation === "flip") {
    const modeSkin = drillId === "modes-trading" ? "trading" : drillId === "modes-paper" ? "paper" : "mission";
    return (
      <div className={rootClass} role="presentation">
        {backdrop}
        <div className="launch-drill-flip-stage">
          <div ref={panelRef} key={drillId} className={"launch-drill-flip-inner launch-drill-mode-" + modeSkin} role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
            <div className="launch-drill-flip-face launch-drill-flip-front" aria-hidden="true"><span className="launch-drill-flip-label">MODE</span></div>
            <div className="launch-drill-flip-face launch-drill-flip-back launch-drilldown-panel">
              <LaunchDrillBody content={content} onClose={onClose} />
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (presentation === "morph") {
    return (
      <div className={rootClass} role="presentation">
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-morph" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  if (presentation === "spotlight") {
    return (
      <div className={rootClass} role="presentation">
        <div className="launch-drill-spotlight-vignette" aria-hidden="true" />
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-spotlight-panel" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  if (presentation === "wipe") {
    return (
      <div className={rootClass} role="presentation">
        <div className="launch-drill-wipe-dim" aria-hidden="true" />
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-wipe-panel" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          {showIso && <LaunchDrillIsoViz rows={content.rows} />}
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  if (presentation === "iso") {
    return (
      <div className={rootClass} role="presentation">
        {backdrop}
        <div ref={panelRef} key={drillId} className="launch-drilldown-panel launch-drill-iso-panel" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
          <LaunchDrillIsoViz rows={content.rows} />
          <LaunchDrillBody content={content} onClose={onClose} stagger />
        </div>
      </div>
    );
  }
  return (
    <div className={rootClass} role="presentation">
      {backdrop}
      <div ref={panelRef} key={drillId} className="launch-drilldown-panel" role="dialog" aria-modal="true" aria-labelledby="launch-drill-title">
        <LaunchDrillBody content={content} onClose={onClose} />
      </div>
    </div>
  );
}

function LaunchVignetteDrilldown({ drillId, scene, auto, reducedMotion, onClose }) {
  if (!drillId) return null;
  return (
    <LaunchIntroDrilldown
      drillId={drillId}
      variant={launchDrillPresentation(drillId)}
      scene={scene}
      auto={auto}
      reducedMotion={reducedMotion}
      onClose={onClose}
    />
  );
}

function LaunchVignetteShell({ type, openDrillId, activeMetricId, autoDrill, reducedMotion, onCloseDrill, children }) {
  const hostRef = useRef(null);
  useDrillMetricOrigin(hostRef, activeMetricId, openDrillId);
  const typeClass = type === "hub" ? " launch-mock-hub"
    : type === "launchers" ? " launch-mock-launchers"
    : type === "modes" ? " launch-mock-modes"
    : "";
  const openVariant = openDrillId ? launchDrillPresentation(openDrillId) : "";
  return (
    <div
      ref={hostRef}
      className={"launch-mock launch-mock-animate launch-mock-drill-host" + typeClass + (openDrillId ? " is-drill-open" : "") + (openVariant ? " is-drill-v-" + openVariant : "")}
      data-scene={type}
    >
      {children}
      <LaunchVignetteDrilldown
        drillId={openDrillId}
        scene={type}
        auto={autoDrill}
        reducedMotion={reducedMotion}
        onClose={onCloseDrill}
      />
    </div>
  );
}

function LaunchVignette({ type, modeIndex, openDrillId, activeMetricId, autoDrill, reducedMotion, onOpenDrill, onCloseDrill }) {
  const onMetric = onOpenDrill;
  const shellProps = { openDrillId, activeMetricId, autoDrill, reducedMotion, onCloseDrill };

  if (!type) return null;

  const mockBar = (title) => (
    <div className="launch-mock-bar launch-mock-bar-in">
      <span className="launch-mock-dot a" /><span className="launch-mock-dot b" /><span className="launch-mock-dot" />
      <span className="launch-mock-title">{title}</span>
    </div>
  );

  if (type === "pulse") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("TEAM PULSE · TODAY")}
        <div className="launch-mock-body">
          <div className="launch-pulse-row">
            <LaunchDrillMetric drillId="pulse-commit" metricId="commit" className="launch-pulse-chip launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Commit forecast">
              <div className="k">COMMIT</div><div className="v">$11.4M</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="pulse-closing" metricId="closing" className="launch-pulse-chip launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Closing in 7 days">
              <div className="k">CLOSING 7D</div><div className="v">8</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="pulse-stalled" metricId="stalled" className="launch-pulse-chip warn launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Stalled deals">
              <div className="k">STALLED</div><div className="v">12</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="pulse-cold" metricId="cold" className="launch-pulse-chip warn launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Cold reps">
              <div className="k">COLD REPS</div><div className="v">3</div>
            </LaunchDrillMetric>
          </div>
          <LaunchDrillMetric drillId="pulse-p0" metricId="p0" className="launch-priority launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="P0 priority">
            <span className="launch-pri">P0</span><span>Atlas Logistics · Critical risk 91</span>
          </LaunchDrillMetric>
          <LaunchDrillMetric drillId="pulse-p1" metricId="p1" className="launch-priority launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="P1 priority">
            <span className="launch-pri">P1</span><span>Nova Health · Stalled · 18d quiet</span>
          </LaunchDrillMetric>
          <LaunchDrillMetric drillId="pulse-p2" metricId="p2" className="launch-priority launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="P2 priority">
            <span className="launch-pri">P2</span><span>Vertex AI · Closes in 4d · 2 threads</span>
          </LaunchDrillMetric>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "scoring") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("SCORING ENGINE · ADMIN")}
        <div className="launch-mock-body">
          <div className="launch-score-lead launch-v-stagger">Problem zones · Deal risk · AI weights · Grade bands</div>
          <div className="launch-score-tags launch-v-stagger">
            <LaunchDrillMetric drillId="scoring-stalled" metricId="tag-stalled" className="tag blue launch-drill-tag" activeMetricId={activeMetricId} onOpen={onMetric} label="Stalled threshold">
              Stalled ≥ 70
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="scoring-cold" metricId="tag-cold" className="tag amber launch-drill-tag" activeMetricId={activeMetricId} onOpen={onMetric} label="Cold rep threshold">
              Cold rep &lt; 55%
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="scoring-churn" metricId="tag-churn" className="tag red launch-drill-tag" activeMetricId={activeMetricId} onOpen={onMetric} label="Churn threshold">
              Churn ≥ 75
            </LaunchDrillMetric>
          </div>
          <div className="launch-score-bar launch-v-stagger"><div className="launch-score-fill" /></div>
          <LaunchDrillMetric drillId="scoring-applied" metricId="applied" className="launch-score-done launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Apply scoring">
            ✓ Applied · 14 deals rescored · alerts refreshed
          </LaunchDrillMetric>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "deals") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("AI DEAL SCORE · ATLAS LOGISTICS")}
        <div className="launch-mock-body">
          <div className="launch-deal-hero launch-v-stagger">
            <LaunchDrillMetric drillId="deals-score" metricId="deal-score" className="launch-deal-score-wrap" activeMetricId={activeMetricId} onOpen={onMetric} label="AI deal score">
              <span className="launch-deal-score">42</span>
            </LaunchDrillMetric>
            <span className="launch-deal-meta">
              <span className="launch-deal-risk">AT RISK</span>
              <span className="launch-deal-factors">6 factors · cfg v1</span>
            </span>
          </div>
          <div className="launch-deal-play launch-v-stagger">
            <span className="launch-deal-p0">P0</span> De-risk this week — exec sync or downgrade forecast
          </div>
          <div className="launch-deal-factors-row launch-v-stagger">Multi-thread · Activity · Stage velocity · Champion strength</div>
          <LaunchDrillMetric drillId="deals-open" metricId="open-deal" className="launch-mock-click launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} asButton label="Open deal">
            OPEN DEAL ↗
          </LaunchDrillMetric>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "alerts") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        <div className="launch-mock-bar launch-mock-bar-in">
          <span className="launch-mock-dot a" /><span className="launch-mock-dot b" /><span className="launch-mock-dot" />
          <LaunchDrillMetric drillId="alerts-count" metricId="alert-count" className="launch-mock-title launch-drill-title-metric" activeMetricId={activeMetricId} onOpen={onMetric} label="Alert inbox">
            ALERTS · 24
          </LaunchDrillMetric>
        </div>
        <div className="launch-mock-body">
          <LaunchDrillMetric drillId="alerts-crit" metricId="alert-crit" className="launch-alert launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Critical alert">
            <div>
              <div style={{ color: "#f87171", fontWeight: 700 }}>CRIT · DE-RISK</div>
              <div style={{ marginTop: 4 }}>Nova Health · risk 88</div>
              <div style={{ color: "rgba(255,255,255,0.4)", marginTop: 4, fontSize: 9 }}>Above critical threshold — escalate this week.</div>
            </div>
          </LaunchDrillMetric>
          <LaunchDrillMetric drillId="alerts-warn" metricId="alert-warn" className="launch-alert launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Warning alert">
            <div>
              <div style={{ color: "#fbbf24", fontWeight: 700 }}>WARN · MULTI-THREAD</div>
              <div style={{ marginTop: 4 }}>Vertex AI · 2 threads · $840K</div>
            </div>
          </LaunchDrillMetric>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "warroom") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("WAR ROOM · Q FORECAST")}
        <div className="launch-mock-body">
          <div className="launch-war-grid">
            <LaunchDrillMetric drillId="warroom-deal" metricId="war-deal" className="launch-war-card launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Forecast deal">
              <div className="launch-war-k">DEAL</div>
              <div className="launch-war-v">Atlas · $1.2M Commit</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="warroom-coach" metricId="war-coach" className="launch-war-card launch-war-action launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Coaching action">
              <div className="launch-war-k action">COACHING · ACTION</div>
              <div className="launch-war-v">Add EB + legal before verbal</div>
            </LaunchDrillMetric>
          </div>
          <LaunchDrillMetric drillId="warroom-cta" metricId="war-cta" className="launch-war-cta launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="War room actions">
            ASK CLAUDE TO DRAFT · OPEN DEAL ↗
          </LaunchDrillMetric>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "hub") {
    const lanes = ["MKT", "SDR", "GEN", "DEAL", "FCST", "WON", "COACH", "CAP", "ALRT", "REN"];
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("FUNNEL HUB · THIS QUARTER")}
        <div className="launch-mock-body launch-mock-hub-body">
          <div className="launch-hub-orbit-mock" aria-hidden="true">
            <div className="launch-hub-orbit-ring launch-hub-ring-in" />
            <LaunchDrillMetric drillId="hub-days" metricId="nucleus" className="launch-hub-nucleus-mock launch-hub-nuc-in" activeMetricId={activeMetricId} onOpen={onMetric} label="Quarter clock">
              <span className="launch-hub-nuc-k">THIS QUARTER</span>
              <span className="launch-hub-nuc-v">48</span>
              <span className="launch-hub-nuc-l">days left</span>
            </LaunchDrillMetric>
            {lanes.map((l, i) => {
              const laneDrill = i === 3 ? "hub-lane-deal" : i === 4 ? "hub-lane-fcst" : null;
              const laneMetric = i === 3 ? "lane-deal" : i === 4 ? "lane-fcst" : "lane-" + i;
              const laneOn = activeMetricId === laneMetric;
              const laneStyle = { "--i": i };
              if (laneDrill) {
                return (
                  <LaunchDrillMetric
                    key={l}
                    drillId={laneDrill}
                    metricId={laneMetric}
                    className={"launch-hub-lane launch-hub-lane-in" + (laneOn ? " on" : "")}
                    style={laneStyle}
                    activeMetricId={activeMetricId}
                    onOpen={onMetric}
                    label={l + " lane"}
                  >
                    {l}
                  </LaunchDrillMetric>
                );
              }
              return (
                <span key={l} className={"launch-hub-lane launch-hub-lane-in" + (laneOn ? " on" : "")} style={laneStyle}>{l}</span>
              );
            })}
          </div>
          <div className="launch-hub-rail-mock">
            <LaunchDrillMetric drillId="hub-rail-when" metricId="rail-when" className="launch-hub-rail-chip launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Time scope">
              WHEN · CURRENT
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="hub-rail-span" metricId="rail-span" className="launch-hub-rail-chip launch-v-stagger" activeMetricId={activeMetricId} onOpen={onMetric} label="Span scope">
              SPAN · QUARTER
            </LaunchDrillMetric>
          </div>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "launchers") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("BOTTOM-LEFT LAUNCHERS")}
        <div className="launch-mock-body launch-dock-shell launch-dock-unified">
          <div className="launch-dock-funnel-flash" aria-hidden="true" />
          <div className="launch-dock-zone launch-dock-unified-row launch-dock-zone-in">
            <span className="launch-dock-zone-label">Bottom-left</span>
            <div className="launch-dock-row">
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-intro" metricId="pill-intro" className="launch-dock-pill intro launch-dock-pop" activeMetricId={activeMetricId} onOpen={onMetric} label="Intro launcher">
                  ▶ INTRO
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Replay</span>
              </div>
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-ring" metricId="pill-ring" className="launch-dock-pill ring launch-dock-pop launch-dock-ring-tap" activeMetricId={activeMetricId} onOpen={onMetric} label="Funnel launcher">
                  ◎
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Funnel</span>
              </div>
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-go" metricId="pill-go" className="launch-dock-pill go launch-dock-pop" activeMetricId={activeMetricId} onOpen={onMetric} label="Launchpad launcher">
                  ⌘ LAUNCH
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Launchpad</span>
              </div>
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-ask" metricId="pill-ask" className="launch-dock-pill ask launch-dock-pop" activeMetricId={activeMetricId} onOpen={onMetric} label="Ask launcher">
                  ✦ ASK
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Ask</span>
              </div>
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-alerts" metricId="alerts-pill" className="launch-dock-pill alerts launch-dock-pop" activeMetricId={activeMetricId} onOpen={onMetric} label="Alerts launcher">
                  ! ALERTS
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Alerts</span>
              </div>
              <div className="launch-dock-item">
                <LaunchDrillMetric drillId="launcher-guide" metricId="pill-guide" className="launch-dock-pill guide launch-dock-pop" activeMetricId={activeMetricId} onOpen={onMetric} label="Guide launcher">
                  ? GUIDE
                </LaunchDrillMetric>
                <span className="launch-dock-hint">Guide</span>
              </div>
            </div>
          </div>
        </div>
      </LaunchVignetteShell>
    );
  }

  if (type === "modes") {
    return (
      <LaunchVignetteShell type={type} {...shellProps}>
        {mockBar("DISPLAY MODES")}
        <div className="launch-mock-body">
          <div className="launch-grid-3">
            <LaunchDrillMetric drillId="modes-trading" metricId="mode-trading" className={"launch-mode-tile trading launch-mode-in" + (modeIndex === 0 ? " on" : "")} activeMetricId={activeMetricId} onOpen={onMetric} label="Trading mode">
              <div className="name">TRADING</div>
              <div className="swatch" />
              <div className="launch-mode-desc">Dense terminal</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="modes-mission" metricId="mode-mission" className={"launch-mode-tile mission launch-mode-in" + (modeIndex === 1 ? " on" : "")} activeMetricId={activeMetricId} onOpen={onMetric} label="Mission mode">
              <div className="name">MISSION</div>
              <div className="swatch" />
              <div className="launch-mode-desc">Exec glass</div>
            </LaunchDrillMetric>
            <LaunchDrillMetric drillId="modes-paper" metricId="mode-paper" className={"launch-mode-tile paper launch-mode-in" + (modeIndex === 2 ? " on" : "")} activeMetricId={activeMetricId} onOpen={onMetric} label="Paper mode">
              <div className="name">PAPER</div>
              <div className="swatch" />
              <div className="launch-mode-desc">Board ready</div>
            </LaunchDrillMetric>
          </div>
        </div>
      </LaunchVignetteShell>
    );
  }

  return null;
}


function LaunchIntro({ onComplete, onFinished, forceShow }) {
  const [visible, setVisible] = useState(forceShow || shouldShowLaunchIntro());
  const [index, setIndex] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [sceneTransition, setSceneTransition] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [modeCycle, setModeCycle] = useState(0);
  const scene = LAUNCH_SCENES[index];
  const progress = ((index + 1) / LAUNCH_SCENES.length) * 100;
  const skipSceneTransition = useRef(true);
  const reducedMotion = usePrefersReducedMotion();
  const drill = useLaunchIntroDrillSequence(scene?.vignette, index, reducedMotion);
  const drillRef = useRef(drill);
  drillRef.current = drill;

  const finish = useCallback(() => {
    markLaunchIntroSeen();
    if (onComplete) onComplete();
    setExiting(true);
    window.setTimeout(() => {
      setVisible(false);
      if (onFinished) onFinished();
    }, 1100);
  }, [onComplete, onFinished]);

  const prepareSceneAdvance = useCallback(() => {
    drillRef.current.clearTimers();
    drillRef.current.closeDrill();
  }, []);

  const goNext = useCallback(() => {
    prepareSceneAdvance();
    setIndex(i => {
      if (i >= LAUNCH_SCENES.length - 1) return i;
      return i + 1;
    });
  }, [prepareSceneAdvance]);

  const goPrev = useCallback(() => {
    prepareSceneAdvance();
    setIndex(i => Math.max(0, i - 1));
  }, [prepareSceneAdvance]);

  // Always open on scene 1 when the film mounts (replay, INTRO button, first visit).
  useEffect(() => {
    setIndex(0);
    setModeCycle(0);
    setExiting(false);
    setSceneTransition(false);
    const mountTimer = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(mountTimer);
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    if (skipSceneTransition.current) {
      skipSceneTransition.current = false;
      return undefined;
    }
    setSceneTransition(true);
    const t = setTimeout(() => setSceneTransition(false), 520);
    return () => clearTimeout(t);
  }, [index, visible]);

  useEffect(() => {
    if (scene && scene.vignette === "modes" && visible) {
      const t = setInterval(() => setModeCycle(c => (c + 1) % 3), 1800);
      return () => clearInterval(t);
    }
    return undefined;
  }, [scene, visible]);

  useEffect(() => {
    if (!visible || !scene || scene.final || scene.vignette) return undefined;
    const t = setTimeout(goNext, scene.duration);
    return () => clearTimeout(t);
  }, [index, visible, scene?.duration, scene?.final, scene?.vignette, goNext]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => {
      if (drill.openDrillId && e.key === "Escape") {
        e.preventDefault();
        drill.closeDrill();
        return;
      }
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        if (scene && scene.final) return;
        goNext();
      }
      else if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, finish, goNext, goPrev, scene, drill.openDrillId, drill.closeDrill]);

  if (!visible || !scene) return null;

  const isFirst = index === 0;
  const isLast = index === LAUNCH_SCENES.length - 1;

  return (
    <div
      className={
        "launch-intro"
        + (drill.openDrillId ? " is-drill-open" : "")
        + (exiting ? " is-exiting" : "")
        + (mounted ? " is-mounted" : "")
        + (sceneTransition ? " is-scene-transition" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label="Orbit introduction"
    >
      <div className="launch-veil" aria-hidden="true" />
      <div className="launch-grain" />
      <div className={"launch-glow g-" + (scene.glow || "blue") + " launch-glow-scene"} />
      <div className="launch-glow g-purple launch-glow-accent" />
      <div className="launch-vignette" />
      <div className="launch-orbit" />

      <div className="launch-chrome launch-chrome-visible">
        <span className="launch-scene-counter">{index + 1} / {LAUNCH_SCENES.length}</span>
        <button type="button" className="launch-skip" onClick={finish}>SKIP INTRO</button>
      </div>

      <div className="launch-progress">
        <div className="launch-progress-fill" style={{ width: progress + "%" }} />
      </div>

      <div key={scene.id} className="launch-scene active launch-scene-enter">
        {scene.id === "open" && (
          <>
            {window.OrbitMark
              ? <window.OrbitMark className="launch-logo-mark launch-scene-copy orbit-mark-glow" size={88} />
              : window.OrbitLogo
                ? <window.OrbitLogo className="launch-logo-mark launch-scene-copy" size={72} />
                : <div className="launch-logo-mark launch-scene-copy" />}
            <h1 className="launch-title-hero launch-scene-copy orbit-grad-text">Orbit</h1>
            <p className="launch-sub launch-sub-spaced launch-scene-copy">One ring around every dollar.</p>
          </>
        )}

        {scene.id === "reveal" && (
          <>
            {window.OrbitMark && (
              <window.OrbitMark className="launch-logo-mark launch-scene-copy orbit-mark-glow" size={64} />
            )}
            {scene.eyebrow && <div className="launch-eyebrow launch-scene-copy">{scene.eyebrow}</div>}
            <h2 className="launch-headline launch-scene-copy orbit-grad-text">{scene.headline}</h2>
            <p className="launch-sub launch-scene-copy">{scene.sub}</p>
          </>
        )}

        {scene.id !== "open" && scene.id !== "reveal" && (
          <>
            {scene.eyebrow && <div className="launch-eyebrow launch-scene-copy">{scene.eyebrow}</div>}
            <h2 className="launch-headline launch-scene-copy">{scene.headline}</h2>
            <p className="launch-sub launch-scene-copy">{scene.sub}</p>
          </>
        )}

        {scene.vignette && (
          <div className="launch-vignette-wrap">
            <LaunchVignette
              type={scene.vignette}
              modeIndex={scene.vignette === "modes" ? modeCycle : 0}
              openDrillId={drill.openDrillId}
              activeMetricId={drill.activeMetricId}
              autoDrill={drill.isAuto}
              reducedMotion={reducedMotion}
              onOpenDrill={drill.openManual}
              onCloseDrill={drill.closeDrill}
            />
          </div>
        )}

        {scene.final && (
          <p className="launch-final-line launch-scene-copy">Every opportunity gets a play. Enter orbit →</p>
        )}
      </div>

      <div className="launch-nav launch-nav-enter">
        <div className="launch-dots" role="tablist" aria-label="Intro scenes">
          {LAUNCH_SCENES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={"launch-dot" + (i === index ? " on" : "") + (i < index ? " done" : "")}
              onClick={() => {
                drill.clearTimers();
                drill.closeDrill();
                setIndex(i);
              }}
              title={s.headline || s.id}
            />
          ))}
        </div>

        <div className="launch-nav-actions">
          <button
            type="button"
            className="launch-nav-btn"
            disabled={isFirst}
            onClick={goPrev}
          >
            ← BACK
          </button>

          {isLast ? (
            <button type="button" className="launch-cta launch-cta-enter" onClick={finish}>
              ENTER ORBIT →
            </button>
          ) : (
            <button
              type="button"
              className="launch-nav-btn launch-nav-next"
              onPointerDown={prepareSceneAdvance}
              onClick={goNext}
            >
              CONTINUE →
            </button>
          )}
        </div>

        <span className="launch-nav-hint">
          {isLast
            ? "Esc to skip"
            : scene.vignette
              ? "Drill demos loop · Continue when ready"
              : "Auto-advances · Space or Continue"}
        </span>
      </div>
    </div>
  );
}

function playLaunchIntro() {
  try {
    window.dispatchEvent(new CustomEvent("rcr-play-launch-intro"));
  } catch (e) {}
}

function LaunchIntroHost() {
  const { openHubOverlay } = window.useApp();
  const [session, setSession] = useState(null);

  useEffect(() => {
    if (shouldShowLaunchIntro()) {
      setSession({ id: Date.now(), fromFirstVisit: true });
    }
    const onPlay = () => {
      setSession({ id: Date.now(), fromFirstVisit: false });
    };
    window.addEventListener("rcr-play-launch-intro", onPlay);
    return () => window.removeEventListener("rcr-play-launch-intro", onPlay);
  }, []);

  if (!session) return null;

  return (
    <LaunchIntro
      key={"launch-" + session.id}
      forceShow
      onComplete={() => {
        try {
          if (window.setHomeStartPreference) window.setHomeStartPreference("home");
        } catch (e) {}
        try {
          openHubOverlay();
        } catch (e) {}
        try {
          window.dispatchEvent(new CustomEvent("rcr-launch-complete"));
        } catch (e) {}
      }}
      onFinished={() => setSession(null)}
    />
  );
}

function LaunchFilmReplay() {
  return (
    <span className="btn primary" onClick={playLaunchIntro}>▶ REPLAY LAUNCH FILM</span>
  );
}

Object.assign(window, {
  LaunchIntro,
  LaunchIntroHost,
  LaunchFilmReplay,
  playLaunchIntro,
  shouldShowLaunchIntro,
  markLaunchIntroSeen,
  resetLaunchIntro,
  LAUNCH_INTRO_VERSION,
});
