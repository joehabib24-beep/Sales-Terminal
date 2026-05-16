/* =========================================================================
   SETTINGS — feature lab / test toggles for product exploration
   ========================================================================= */

const FEATURE_GROUPS = [
  {
    id: "experience",
    title: "Experience",
    blurb: "Shell, motion, and first-impression surfaces.",
    items: [
      { key: "featWarRoomAutoplay", label: "War Room auto-rotate", hint: "Slides through top deals every 14 seconds" },
      { key: "featTickerTape", label: "Ticker tape", hint: "Scrolling wins and slips under the KPI row" },
      { key: "featPipelineFocus", label: "Pipeline Focus gauge", hint: "Quarter-by-quarter “what to work on” cards on Dashboard" },
      { key: "featTelescope", label: "Telescope (Orbit)", hint: "Forward outlook in the hub — bottom-right while Orbit is open; hidden on other screens" },
      { key: "featGuidedTours", label: "Page guide (bottom-right)", hint: "Friendly walkthrough button on every screen" },
      { key: "featFocusMode", label: "Focus mode", hint: "Hides right sidebar for a cleaner canvas" },
      { key: "featReducedMotion", label: "Reduce motion", hint: "Turns off pulses, ticker, and War Room auto-advance" },
    ],
  },
  {
    id: "intelligence",
    title: "Intelligence",
    blurb: "AI assists, scoring, and anomaly surfaces.",
    items: [
      { key: "featAskClaude", label: "Ask Claude", hint: "AI bar (⌘J), sidebar tile, command menu" },
      { key: "featDealAiScore", label: "Deal AI scorecard", hint: "Win odds + reasons inside deal details" },
      { key: "featDealHealthBadges", label: "Deal health badges", hint: "Risk chips on pipeline rows and popouts" },
      { key: "featSnapshotSandbag", label: "Forecast sandbagger radar", hint: "Flags reps who under- or over-call" },
      { key: "featAnomalyFeed", label: "Time Machine anomalies", hint: "“Something odd happened” feed while scrubbing weeks" },
      { key: "featTimeMachinePlay", label: "Time Machine auto-play", hint: "Automatically steps through past weeks" },
      { key: "featManagerDigest", label: "Manager digest panel", hint: "Weekly narrative summary (prototype copy)" },
    ],
  },
  {
    id: "pipeline",
    title: "Pipeline",
    blurb: "Deal grid power features and drill culture.",
    items: [
      { key: "featDrillEverywhere", label: "Click any number to dig in", hint: "↗ arrows open underlying lists" },
      { key: "featExplainDrillHints", label: "Plain drill hints", hint: "Tooltips say “See the deals behind this”" },
      { key: "featTerritoryDragDrop", label: "Territory drag-and-drop", hint: "Move accounts between reps on Territory Planner" },
      { key: "featDealsBulkActions", label: "Deals bulk actions", hint: "Select many deals → change stage or forecast" },
      { key: "featDealsInlineEdit", label: "Deals inline edit", hint: "Double-click a cell to edit in the grid" },
      { key: "featSavedViewsBar", label: "Saved views bar", hint: "Pin filters like “Whales” or “Commit risk” on Deals" },
      { key: "featCompareLastPeriod", label: "Compare vs last period", hint: "Show ▲▼ deltas on more KPI cards" },
    ],
  },
  {
    id: "demand",
    title: "Demand & people",
    blurb: "Top-of-funnel and coaching depth.",
    items: [
      { key: "featMarketingIcp", label: "Marketing lead quality", hint: "Ideal / Good / Stretch / Poor fit chart" },
      { key: "featActivityCoaching", label: "Activity coaching queue", hint: "Who needs a manager conversation this week" },
      { key: "featCoachingHeatmap", label: "Competency heatmap", hint: "Skills grid per rep on Coaching" },
      { key: "featCohortCompare", label: "Cohort head-to-head", hint: "Compare segments side-by-side" },
      { key: "featRepSpotlight", label: "Rep spotlight cards", hint: "Highlight top / at-risk reps on Reps screen" },
    ],
  },
  {
    id: "customer",
    title: "Customer & renewals",
    blurb: "Retention and expansion experiments.",
    items: [
      { key: "featRenewalCountdown", label: "Renewal countdown", hint: "Days-until-renewal on renewal rows" },
      { key: "featClosingWeekPulse", label: "Closing-this-week pulse", hint: "Sidebar list pulses when deals close in 7d" },
    ],
  },
  {
    id: "accessibility",
    title: "Accessibility & clarity",
    blurb: "Make the terminal easier to read for everyone.",
    items: [
      { key: "featLargerText", label: "Larger text", hint: "Bumps base font ~12% app-wide" },
      { key: "featHighContrastHelp", label: "High-contrast guide", hint: "Brighter help button and popover" },
      { key: "featNarrativeKpis", label: "Plain-English KPI subtitles", hint: "Adds short explanations under metric names" },
      { key: "featColorBlindPalette", label: "Color-blind safe charts", hint: "Uses patterns + blue/orange instead of red/green only" },
      { key: "featKeyboardHints", label: "Keyboard shortcut hints", hint: "Shows shortcuts in the status bar" },
    ],
  },
  {
    id: "onboarding",
    title: "Onboarding",
    blurb: "First-time and returning user guidance.",
    items: [
      { key: "featMorningBriefing", label: "Morning briefing on Dashboard", hint: "Opens the guide automatically first visit of the day" },
    ],
  },
  {
    id: "labs",
    title: "Labs · demo only",
    blurb: "Stress-test layouts and exec-friendly modes.",
    items: [
      { key: "featExecutiveMode", label: "Executive blur mode", hint: "Hides dollar amounts until you hover" },
      { key: "featSyntheticDrama", label: "Synthetic drama", hint: "Inflates “problem” counts for punchier demos" },
      { key: "featPopoutRich", label: "Rich detail panels", hint: "Full account / rep / campaign side panels" },
      { key: "featCelebrationToasts", label: "Win celebration toasts", hint: "Brief banner when you mark a deal Won (demo)" },
    ],
  },
];

function SettingsPage() {
  const { tweaks, setTweaks, setRoute } = useApp();
  const enabledCount = FEATURE_GROUPS.reduce(
    (n, g) => n + g.items.filter((it) => tweaks[it.key] !== false).length,
    0
  );
  const totalCount = FEATURE_GROUPS.reduce((n, g) => n + g.items.length, 0);

  const toggle = (key) => setTweaks({ [key]: tweaks[key] === false });

  const setAll = (on) => {
    const patch = {};
    FEATURE_GROUPS.forEach((g) =>
      g.items.forEach((it) => {
        patch[it.key] = on;
      })
    );
    setTweaks(patch);
  };

  return (
    <>
      <div className="kpi-strip" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        <div className="kpi-cell">
          <div className="k">Features on</div>
          <div className="v">{enabledCount}<span className="dim" style={{ fontSize: 14 }}> / {totalCount}</span></div>
        </div>
        <div className="kpi-cell">
          <div className="k">Display mode</div>
          <div className="v dim">
            {window.displayModeLabel
              ? window.displayModeLabel(window.resolveDisplayMode(tweaks))
              : (tweaks.paper ? "Paper" : "Trading floor")}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="k">Density</div>
          <div className="v dim">{tweaks.density}</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Guide</div>
          <div className="v dim">{tweaks.featGuidedTours !== false ? "On" : "Off"}</div>
        </div>
      </div>

      <div className="zone" style={{ margin: "8px 10px 0" }}>
        <div className="zone-h">
          <span>FEATURE LAB · TEST SETTINGS</span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span className="btn" onClick={() => setAll(true)}>ENABLE ALL</span>
            <span className="btn" onClick={() => setAll(false)}>DISABLE ALL</span>
            <span className="btn" onClick={() => setTweaks(window.__TWEAK_DEFAULTS__)}>RESET DEFAULTS</span>
            <span className="btn" onClick={() => setRoute("admin")}>FIELD DICTIONARY ↗</span>
          </span>
        </div>
        <div style={{ padding: "12px 14px", fontSize: 11, color: "var(--dim)", lineHeight: 1.55, borderBottom: "1px solid var(--hair)" }}>
          Flip features on or off to decide what ships in v1. Changes apply instantly.
          Pick a look with <b>Display</b> in the top bar (Trading Floor, Mission Control, Phosphor, Paper). Scanlines and ticker speed are in the <b>TWEAKS</b> panel when edit mode is on.
        </div>
      </div>


      <div className="zone" style={{ margin: "8px 10px 0" }}>
        <div className="zone-h"><span>LAUNCH EXPERIENCE</span><span className="dim">~60s cinematic intro</span></div>
        <div style={{ padding: "12px 14px", fontSize: 11, color: "var(--dim)", lineHeight: 1.55 }}>
          First-time visitors see a guided film: Team Pulse, Scoring Engine, deal intelligence, alerts, War Room, and display modes.
          {" "}<span className="dim">Add <b>?intro=1</b> to the URL to force it.</span>
          <div style={{ marginTop: 10 }}>
            {window.LaunchFilmReplay && <window.LaunchFilmReplay />}
          </div>
        </div>
      </div>

      <div className="zone" style={{ margin: "8px 10px 0" }}>
        <div className="zone-h"><span>DATA SOURCE</span><span className="dim">demo · production ready</span></div>
        <div style={{ padding: "12px 14px", fontSize: 11, color: "var(--dim)", lineHeight: 1.55 }}>
          <b>Current:</b> Synthetic demo data (safe for UX reviews).<br/>
          <b>Next:</b> Connect Salesforce or your CRM to replace fixtures — pipeline, forecast, and renewals will flow from live objects.<br/>
          <span className="btn" style={{ marginTop: 8, display: "inline-flex" }} onClick={() => setRoute("admin")}>VIEW FIELD DICTIONARY ↗</span>
        </div>
      </div>

      <div className="settings-grid">
        {FEATURE_GROUPS.map((group) => (
          <div key={group.id} className="zone settings-group">
            <div className="zone-h">
              <span>{group.title.toUpperCase()}</span>
              <span className="dim">{group.items.filter((it) => tweaks[it.key] !== false).length}/{group.items.length} on</span>
            </div>
            <div className="settings-group-blurb">{group.blurb}</div>
            <div className="settings-toggles">
              {group.items.map((it) => {
                const on = tweaks[it.key] !== false;
                return (
                  <div key={it.key} className={"settings-row" + (on ? " on" : "")} onClick={() => toggle(it.key)}>
                    <div className="settings-row-main">
                      <span className={"settings-pill" + (on ? " on" : "")}>{on ? "ON" : "OFF"}</span>
                      <span className="settings-label">{it.label}</span>
                    </div>
                    <span className="settings-hint">{it.hint}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="zone" style={{ margin: "8px 10px 12px" }}>
        <div className="zone-h"><span>QUICK PRESETS</span></div>
        <div className="chip-row" style={{ padding: "10px 14px 14px", flexWrap: "wrap" }}>
          <span className="chip" onClick={() => setTweaks({
            featWarRoomAutoplay: true, featTickerTape: true, featPipelineFocus: true,
            featDrillEverywhere: true, featAskClaude: true, featGuidedTours: true,
            featHighContrastHelp: true, featMorningBriefing: true, featExplainDrillHints: true,
            featExecutiveMode: false, featSyntheticDrama: false,
          })}>CRO MORNING</span>
          <span className="chip" onClick={() => setTweaks({
            featExecutiveMode: true, featSyntheticDrama: false, featAskClaude: false,
            featWarRoomAutoplay: false, featGuidedTours: true, featHighContrastHelp: true,
            featFocusMode: true, featLargerText: true,
          })}>BOARD DECK</span>
          <span className="chip" onClick={() => setTweaks({
            featSyntheticDrama: true, featWarRoomAutoplay: true, featAnomalyFeed: true,
            featSnapshotSandbag: true, featDealAiScore: true, featCelebrationToasts: true,
          })}>DEMO DAY</span>
          <span className="chip" onClick={() => setTweaks({
            featDrillEverywhere: true, featDealsBulkActions: true, featDealsInlineEdit: true,
            featTerritoryDragDrop: true, featPopoutRich: true, featSavedViewsBar: true,
          })}>REVOPS POWER USER</span>
          <span className="chip" onClick={() => setTweaks({
            featLargerText: true, featHighContrastHelp: true, featGuidedTours: true,
            featExplainDrillHints: true, featNarrativeKpis: true, featReducedMotion: true,
            featMorningBriefing: true, featKeyboardHints: true,
          })}>NEW USER FRIENDLY</span>
        </div>
      </div>
    </>
  );
}

Object.assign(window, { SettingsPage, FEATURE_GROUPS });
