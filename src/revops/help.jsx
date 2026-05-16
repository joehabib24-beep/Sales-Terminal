/* =========================================================================
   HELP WALKTHROUGH v2 — sequential section-by-section guided tour
   Each step: target selector + what / how / clicks-do, auto-scrolls + highlights.
   ========================================================================= */

const { useState: useStateH, useEffect: useEffectH, useRef: useRefH } = React;

const PAGE_INTROS = {
  home: "Your starting point — pick what you're here to do instead of hunting through tabs.",
  dash: "Your morning briefing — how the quarter is tracking in one screen.",
  warroom: "Walk through your biggest deals, one at a time — built for forecast meetings.",
  marketing: "See if marketing is bringing in enough good leads before they become pipeline.",
  campaigns: "Which campaigns are worth more budget, and which to pause.",
  activity: "How hard the team is working, and who may need coaching.",
  accounts: "Your customer book — who is healthy, who needs attention.",
  lifecycle: "The full journey from first lead to renewal, in one funnel.",
  deals: "Every open opportunity — sort, filter, and update in one table.",
  cohorts: "Compare performance by segment, region, or campaign.",
  forecast: "What reps say they will close vs targets.",
  snapshot: "How the forecast changed week over week.",
  tmachine: "Rewind pipeline history to spot surprises.",
  reps: "How each salesperson is performing against quota.",
  coaching: "Team strengths and gaps across selling skills.",
  territory: "Territory capacity — utilization, hiring signals, and drag-to-rebalance planning.",
  renewreview: "What renewals are coming up and which need a save plan.",
  renewals: "The full list of upcoming renewals.",
  settings: "Turn experimental features on or off while we design the product.",
  admin: "Technical field list for your CRM team (you can skip this).",
};

const HELP_SECTIONS = {
  what: "What you're looking at",
  how: "What to do with it",
  click: "If you click it",
};

const TOURS = {
  home: [
    { target: ".home-hub-orbit", title: "Intent wheel",
      what: "Clockwise from top: Marketing → SDR activity → pipeline gen → deals → forecast → closed won → coaching → capacity → alerts → renewals.",
      how: "The center is Orbit Arc plus timeframe controls (Period, Length, Pace). The same selectors appear in the Orbit Arc sheet header and update lane metrics live. Watch flags sit on the right; pulse summarizes the active window on the left.",
      click: "Open Orbit Arc to scan all lanes and adjust timeframe in the header, or use Watch out and the pulse rail to jump into a lane." },
    { target: ".app-bottom-left-dock", title: "Bottom-left launchers",
      what: "One row on the bottom-left: ▶ INTRO · ◎ funnel · ⌘ LAUNCH · ✦ ASK · ! ALERTS · ? GUIDE — same on every screen.",
      how: "These follow you everywhere — no hunting through menus. ALERTS shows a badge when items need attention.",
      click: "Try ⌘K or tap ⌘ LAUNCH for Launchpad, ⌘J for ASK, or tap INTRO anytime to re-watch the launch scenes (including hub and launchers)." },
    { target: ".home-hub-footer", title: "Footer shortcuts",
      what: "Jump to the dashboard or set your default start screen.",
      how: "Use Act on watch items for the fastest path. Check “Start on dashboard next time” if you prefer the classic overview.",
      click: "You can always return here via the Home tab or press g then u." },
  ],
  dash: [
    { target:".kpi-strip", title:"Your morning scoreboard",
      what:"Eight numbers that answer the big questions: How much pipeline do we have? What did we commit to close? Are we on track for the quarter?",
      how:"Glance here first every day. Green usually means improving; red means pay attention.",
      click:"Click any number to see the actual deals behind it. A small ↗ arrow means you can dig deeper." },
    { target:".bookings-pace", title:"Are we on pace to hit the quarter?",
      what:"Shows how much revenue you've already booked, how much you need, and how many days are left.",
      how:"Look at the badge: AHEAD means you're in good shape, BEHIND means the team needs to accelerate.",
      click:"Use the buttons to see what's already won vs what's still needed to call the number." },
    { target:".pfg-wrap", title:"Where to focus by quarter",
      what:"Each future quarter gets a simple recommendation — like “close what's already late” or “fix top-of-funnel.”",
      how:"You don't need to read every chart. Start with the action label on the quarter that matters most right now.",
      click:"Click a quarter card to jump straight to the deals that need work." },
    { target:".dash-grid", title:"Charts that tell the rest of the story",
      what:"Visual breakdowns: deals by stage, forecast categories, problem areas, and your largest open opportunities.",
      how:"If two charts disagree, that's a signal something changed — worth a conversation with your team.",
      click:"Click bars, rings, or colored cells to open the list of deals or accounts behind them." }
  ],
  warroom: [
    { target:".wr-topbar", title:"WAR ROOM CONTROLS",
      what:"Auto-rotates through the 8 highest-stakes open deals. 14 seconds per deal.",
      how:"Use Space to pause, ← → to navigate, Esc to exit. Or click the dots at the top to jump.",
      click:"Click a deal-position dot to jump straight to it." },
    { target:".wr-card-head", title:"DEAL HEADLINE",
      what:"Account name, ID, segment/region/vertical, amount, stage, close date, owner. Risk score on the right.",
      how:"This is the one-line read on the deal. Risk >70 = serious problem.",
      click:"Nothing yet — it's the marquee. Stakeholders and activity are below." },
    { target:".wr-rail", title:"STAGE RAIL",
      what:"The deal's position in the sales funnel.",
      how:"Pulsing amber dot = where it is right now. Green past stages = done. Days in current stage shown.",
      click:"Read-only timeline. Use Time Machine if you want to see the historical moves." },
    { target:".wr-persona-matrix", title:"PERSONA COVERAGE",
      what:"Are the right buyer personas mapped to this deal? 7 ideal roles (Economic Buyer, Champion, Exec Sponsor, User, Procurement, Legal, Security).",
      how:"✓ = covered. ✕ red = critical gap. ○ dim = optional. Critical gaps trigger the red callout below the grid.",
      click:"Hover any persona pip for why it matters. Critical gaps need rep action this week." },
    { target:".wr-act", title:"21-DAY ACTIVITY HEATMAP",
      what:"Density of touches (emails, calls, meetings, notes) on this deal over the last 3 weeks.",
      how:"Brighter cells = more activity. Look for gaps — silence is a leading indicator of slip.",
      click:"Click any day to see the actual events logged that day (call/email/meeting/note with outcome)." },
    { target:".wr-col-ai", title:"COACHING HIGHLIGHTS",
      what:"Topic-by-topic plays scoped to THIS deal's pattern. Stakeholder Map · Contract Velocity · Competitive Play · Stage Velocity · Deal Health.",
      how:"Each card has ACTION (what to do), BODY (why), WHO (rep + manager / CRO / legal), and rationale on hover of the (i) icon.",
      click:"ASK CLAUDE TO DRAFT sends the deal to the AI bar for outreach drafting. OPEN DEAL drills into the full popout." }
  ],
  marketing: [
    { target:".kpi-strip", title:"MARKETING KPI STRIP",
      what:"MQL count · MQL→SQL rate · ICP fit % · blended CPL · sourced pipeline · won $ · marketing CAC.",
      how:"Read top-of-funnel health first. MQL volume alone isn't enough — fit% matters.",
      click:"Any cell drills into the underlying leads/campaigns." },
    { target:".dash-grid", title:"FUNNEL CHARTS",
      what:"Lead volume trend (12W), ICP fit distribution, Lead→Won funnel.",
      how:"The ICP distribution is the quickest read on lead quality — Ideal + Good should be ≥70%. Poor Fit creeping past 15% means marketing is buying junk.",
      click:"Bars in the funnel drill into the leads at that stage." },
    { target:".sdr-grid", title:"SDR ACTIVITY",
      what:"Org-wide outbound: emails / calls / meetings with reply, connect, held rates.",
      how:"Each cell has a sentiment bar (green/yellow/red) under it — proportion of positive / neutral / negative responses.",
      click:"Drills into the activity tab filtered to outbound for the channel." },
    { target:".book-table:nth-of-type(1)", title:"CHANNEL PERFORMANCE",
      what:"Per-channel ROI (Inbound / Outbound / Field / Partner / Paid / Content / Email).",
      how:"Pipe ratio is the headline number. >5× is excellent, <3× is wasted spend.",
      click:"Read-only summary. Use Campaigns tab to drill individual campaigns." }
  ],
  campaigns: [
    { target:".kpi-strip", title:"CAMPAIGN ROLLUP",
      what:"Total campaigns running, QTD spend, sourced pipe, won $, avg pipe ratio.",
      how:"Use this as the executive-level read before scrolling into the table.",
      click:"Cells drill into the active campaign list." },
    { target:".book-table", title:"CAMPAIGN ROI TABLE",
      what:"Every campaign with spend, leads, MQLs, SQLs, pipeline, won, pipe ratio, CAC.",
      how:"Sort by pipe ratio (default). Red = underperforming, green = double-down. Red dot = active campaign below 3× threshold.",
      click:"Click any row for the full campaign popout: funnel + persona breakdown + channel mix + sourced deals + auto-detected signals." }
  ],
  activity: [
    { target:".act-highlights", title:"HIGHLIGHT CARDS",
      what:"Four quick reads: PERSON OF THE WINDOW · MESSAGING CHAMPION · COACHING TARGET · TREND.",
      how:"These are the headlines a sales manager would surface in their weekly 1:1s. Person of the Window = best composite activity+conversion. Messaging Champion = highest email reply rate.",
      click:"Click any card to open that rep's popout." },
    { target:".agg-banner", title:"ORG AGGREGATES",
      what:"Total reps active · touches · emails · calls · meetings · flow completion · overdue · spammers count.",
      how:"Spammers card = reps with high email volume AND low reply rate. Click filters to that subset.",
      click:"Overdue and Spammers tiles filter the table below. Click ALL to clear." },
    { target:".act-grid", title:"CHANNEL MIX",
      what:"Email / Call / Meeting / Social org-wide with conversion rates floored against benchmarks.",
      how:"4% reply floor for email, 15% connect floor for calls. Anything below = coaching opportunity.",
      click:"Read-only. The rep table below has per-rep granularity." },
    { target:".rr-action-table", title:"REP ACTIVITY TABLE",
      what:"Every rep's profile: email volume, reply rate, calls, connect, meetings, held, social, flow enrollments, completion, overdue, top flag.",
      how:"Click any column header to sort asc/desc. Use horizon chips above (WTD / L7D / L30D / L90D / QTD) to rescope.",
      click:"Click any row to open the rep popout with charts, benchmarks, success analysis." },
    { target:".zone:last-of-type", title:"COACHING RECOMMENDATIONS",
      what:"Reps with ≥1 active flag, prioritized for 1:1 conversations.",
      how:"Each rep card lists their top 3 flags. Red = urgent, yellow = watch, green = good.",
      click:"Click any rep to open their popout — start coaching prep from there." }
  ],
  accounts: [
    { target:".kpi-strip", title:"BOOK OF BUSINESS KPIs",
      what:"Total accounts, ARR, ENT count, health bands (Healthy/Watch/At Risk).",
      how:"Watch the At Risk count — it should never exceed ~12% of book.",
      click:"At Risk tile filters table to red-health accounts." },
    { target:".chip-row", title:"FILTERS",
      what:"Filter the book by ALL / ENT / AT RISK.",
      how:"Stack filters with chips. Click an active chip to deactivate.",
      click:"Chips toggle on/off." },
    { target:".book-table", title:"ACCOUNT TABLE",
      what:"Every account: health pill · name · segment · region · vertical · ARR · tenure · products · employees · last touch.",
      how:"Yellow last-touch = >21d. Red health pill = active churn risk.",
      click:"Click any account for the full popout: ICP fit, persona coverage, buying signals, 30-day activity heatmap, health trend, deals + history, renewal status." }
  ],
  lifecycle: [
    { target:".kpi-strip", title:"LIFECYCLE KPIs",
      what:"MQL → SQL → Open → Commit → Won → Renewal Book → ARR At Risk.",
      how:"Read left-to-right — that's the funnel order. Drop-offs between cells are conversion losses.",
      click:"Each card drills the underlying records." },
    { target:".crings-wrap", title:"END-TO-END CONCENTRIC FUNNEL",
      what:"% of MQLs reaching each subsequent stage. Outer ring = demand (100%), inner = won (<0.5% in most B2B).",
      how:"Compare against benchmark line at the bottom — 0.38% MQL→Won is typical, anything above is selling well.",
      click:"Click any ring segment or legend row to drill that stage's deals." },
    { target:".lc-conv", title:"STAGE-TO-STAGE CONVERSION",
      what:"Each handoff (MQL→SAL, SAL→SQL, etc) with conversion rate and trend.",
      how:"Below-trend handoffs are leaks. Compare against last quarter.",
      click:"Click any row to drill the deals at the destination stage." },
    { target:".ladder", title:"METRIC LADDER",
      what:"5 bands × 6 stages = 30 cells. Volume / Dollars / Velocity / Quality / vs Plan.",
      how:"This is the comprehensive lifecycle health read. Use horizon buttons (WTD/QTD/L90/L12M) at the top of the page to rescope.",
      click:"Every cell with a ↗ chevron drills." }
  ],
  deals: [
    { target:".kpi-strip", title:"DEALS ROLLUP",
      what:"Open count · open pipe · weighted · commit · best · stalled · slipped.",
      how:"Stalled count >5 = problem. Slipped >0 means deals pushed from prior Q.",
      click:"Cells drill into the underlying filtered deal list." },
    { target:".chip-row", title:"FILTER CHIPS",
      what:"Stack any filters: OPEN + THIS Q + STALLED + WHALES + COMMIT etc.",
      how:"Multi-select friendly. Use the search box for free-text account/owner/ID lookup.",
      click:"Chips toggle. CLEAR ALL resets." },
    { target:".grid-wrap", title:"DEAL GRID",
      what:"Virtualized table handling thousands of rows. Sortable, draggable columns, multi-select for bulk actions.",
      how:"Double-click cells with dotted underlines to edit (close date, amount, stage, forecast). Drag column headers to reorder. Shift-click to multi-select.",
      click:"Click a row to open the deal popout. Bulk-select shows the action bar at the top." }
  ],
  cohorts: [
    { target:".chip-row", title:"GROUP BY",
      what:"Slice deals by Segment, Region, Vertical, Campaign Source, or Pod.",
      how:"Sort the cohorts by Win Rate, Cycle, Won $, Total $, ASP, or Deal Count.",
      click:"Toggle VIEW between RINGS and LEADERBOARD." },
    { target:".cohort-grid, .cohort-leaderboard", title:"COHORT VIEW",
      what:"Side-by-side comparison of each cohort. Rings = concentric funnel per cohort. Leaderboard = ranked list with shared-scale bars.",
      how:"Best/worst auto-flagged with green/red badges. Stage funnel below each card shows count at each stage including won/lost.",
      click:"Click any cohort stat or funnel cell to drill into the deals." },
    { target:".cohort-compare", title:"HEAD-TO-HEAD",
      what:"Same metric on a shared scale across all cohorts.",
      how:"Use this to spot outliers. Cycle bar uses inverse opacity (shorter cycle = stronger bar).",
      click:"Read-only summary." }
  ],
  forecast: [
    { target:".kpi-strip", title:"FORECAST ROLLUP",
      what:"Target · Closed · Commit · Callable (closed+commit) · Best Case · Gap to Target · Upside.",
      how:"Callable is the trust number — what you'd defend on the forecast call. Gap is what you still need.",
      click:"Cells drill into commit/best deals." },
    { target:".fcst-acc", title:"FORECAST ACCURACY",
      what:"7-quarter history of what was Called vs Booked. Stacked bar shows the spread.",
      how:"Average accuracy in the right summary. If trend is below 90%, the team is over-calling.",
      click:"VIEW WINS opens the Won deals drill." },
    { target:".dash-grid", title:"ATTAINMENT RINGS · WATERFALL · BULLETS",
      what:"Q attainment rings, target accounting waterfall, and per-rep callable-vs-target bullet bars.",
      how:"Rings show closed → +commit → +best progression. The bullet bars list top 8 reps with target ticks.",
      click:"Click any ring or rep to drill into the deals or rep page." },
    { target:".options-chain", title:"OPTIONS CHAIN",
      what:"Per-rep forecast detail: target / closed / commit / callable / vs target / best / pipe / upside / deal count / coverage.",
      how:"Stock-options-style layout — red rows = below floor.",
      click:"Click any rep to drill into their full popout." }
  ],
  snapshot: [
    { target:".snap-rail", title:"SNAPSHOT RAIL",
      what:"8 weekly forecast snapshots. Live (green underline) = current. Past weeks frozen.",
      how:"Click any tile to time-travel the forecast view. Use ← → keys.",
      click:"Click a tile to jump to that snapshot." },
    { target:".chip-row", title:"VIEW TOGGLE",
      what:"ROLLUP / WEEK-OVER-WEEK / REP CALL HISTORY.",
      how:"Each view answers a different question. Rollup = trend. WoW = deal movements. Rep History = sandbaggers vs overcallers.",
      click:"Toggle views to compare." },
    { target:".dash-grid", title:"COMPOSITION + 3-WAY",
      what:"Composition stacked bar (closed / commit / best). 3-way comparison table: prior → current → projected next.",
      how:"Read the delta column to see swing direction.",
      click:"Drill cells where chevrons appear." }
  ],
  tmachine: [
    { target:".tm-scrub", title:"WEEK SCRUBBER",
      what:"12 weeks of pipeline history. Click any week, drag the playhead, or hit Play.",
      how:"Speed selector top-right (0.4× → 4×). Press Space to play/pause.",
      click:"Click a tick to jump. Drag the playhead for fine control." },
    { target:".tm-body", title:"THREE-COL VIEW",
      what:"Stage balance for the week · movement events · anomaly feed.",
      how:"Anomalies pulse on the week they're detected. Filter by JUMP/AMT/PUSH/STUCK.",
      click:"Every event row drills into the deal. Anomaly rows do the same." },
    { target:".tm-trend-row", title:"TREND ROW",
      what:"Cumulative wins curve · stage transitions for the week · top movers by $.",
      how:"The curve gives you the longitudinal view. Transitions show which handoffs are happening.",
      click:"Top mover rows open the deal." }
  ],
  reps: [
    { target:".kpi-strip", title:"REP ROLLUP",
      what:"Total reps · avg attainment · count above 100% · count 55-99% · count cold · count ramping.",
      how:"Click any band to filter the tile grid below.",
      click:"Cells filter the rep grid." },
    { target:".dash-grid", title:"ATTAINMENT DISTRO + CALLABLE",
      what:"4 mini rings showing band distribution. Top 6 reps with callable vs target bullets.",
      how:"Mini rings click to filter the tile grid (active filter highlighted).",
      click:"Click rings to filter. Click bullet bars to drill rep deals." },
    { target:".rep-tiles", title:"REP TILES",
      what:"Trader-floor grid of every rep, sorted by attainment.",
      how:"Each tile shows attainment %, closed/quota, attainment progress bar, 13W activity sparkline, coverage / win-rate / days since last won.",
      click:"Click any tile for the full rep popout with charts, benchmarks vs team, personal funnel, success analysis, red flags." }
  ],
  coaching: [
    { target:".kpi-strip", title:"COMPETENCY ROLLUP",
      what:"Team-level scores across the five core sales competencies: Discovery · Multi-threading · Forecast Hygiene · Negotiation · Customer Expansion.",
      how:"Scores are 0-100 against company benchmarks. Anything below 60 = coaching priority.",
      click:"Click any competency cell to see all reps ranked on it." },
    { target:".coach-radar", title:"TEAM RADAR",
      what:"Visual representation of competency strengths and gaps for the selected team or pod.",
      how:"Outer = stronger. Compare team shape against the org benchmark overlay.",
      click:"Click a competency axis to drill into rep-level scores." },
    { target:".coach-grid", title:"REP COMPETENCY HEATMAP",
      what:"Per-rep × per-competency scoring grid. Green = strong, yellow = developing, red = needs coaching.",
      how:"Read rows for rep profile. Read columns to spot team-wide weak spots.",
      click:"Click any cell for the underlying signal that drove the score." }
  ],
  renewreview: [
    { target:".kpi-strip", title:"RENEWAL KPIs",
      what:"Renewals up · ARR up · GRR · NRR · On Track · Watch · At Risk.",
      how:"GRR target is 92%, NRR target is 105%+. Below = save action needed.",
      click:"At Risk drills into the churn-risk renewal list." },
    { target:".dash-grid", title:"QUARTER BOOK + PERF + RED FLAGS",
      what:"Forward 4-quarter book chart · performance bars (GRR/NRR/coverage) · top 6 red-flag accounts.",
      how:"Click quarter rows to focus that Q. Performance bars show actual vs target with tick marks.",
      click:"Red flag accounts drill the renewal record." },
    { target:".zone:last-of-type", title:"ACTION QUEUE",
      what:"Sorted by ARR × churn signal. Computed next action per row.",
      how:"This is the CSM's morning to-do list. Top of queue = highest leverage save.",
      click:"Click any row to drill the renewal." }
  ],
  admin: [
    { target:".admin-summary", title:"FIELD COMPLEXITY SUMMARY",
      what:"Total fields documented · count easy / medium / hard / smoke-test.",
      how:"Smoke test = data most orgs can't get clean. Hard = needs ML or NLP. Use this to scope implementation.",
      click:"Read-only summary." },
    { target:".admin-toolbar", title:"DATA STATE",
      what:"What data the platform is running on. REVERT clears local edits; FULL RESET wipes everything.",
      how:"Use these during demos to reset state.",
      click:"REVERT TO DUMMY DATA clears your sandbox changes. FULL RESET nukes all localStorage." },
    { target:".admin-import-export", title:"EXPORT TEMPLATE + UPLOAD",
      what:"Download CSV templates per tab; drop filled-in files back for parsing.",
      how:"Give the template to your CRM admin. They fill in real org data, you upload, the platform routes to screens.",
      click:"Click any EXPORT TEMPLATE button to download. Drop files into the upload zone." },
    { target:".admin-section:nth-of-type(2)", title:"ORG METADATA",
      what:"10 sections × 120 fields documenting everything the platform needs to know about your org.",
      how:"Click any section header (PEOPLE & TEAMS, QUOTAS, etc) to expand the field-level schema.",
      click:"Section headers expand/collapse. Each expanded row shows: field name · example · source system · feasibility · notes." }
  ]
};

const DEFAULT_TOUR = [
  { target:"body", title:"Explore this page",
    what:"This screen is interactive. Most numbers and charts open a detail panel when you click them.",
    how:"Look for ↗ arrows — they mean “click to see more.” You can always press Esc to close a panel.",
    click:"Try clicking any metric you care about. You'll see the underlying deals or accounts, and you can export a spreadsheet if needed." }
];

const GROUPS_MAP = {
  home: "Home", dash: "Dashboard", warroom: "War Room",
  marketing: "Marketing", campaigns: "Campaigns", activity: "Activity", accounts: "Accounts",
  lifecycle: "Lifecycle", deals: "Deals", cohorts: "Cohorts",
  forecast: "Forecast", snapshot: "Forecast Snapshots", tmachine: "Time Machine",
  reps: "Reps", coaching: "Competency Coaching",
  renewreview: "Renewal Review", renewals: "Renewal List",
  settings: "Settings", admin: "Admin"
};

function isGuidedTourDone() {
  try {
    return localStorage.getItem(window.GUIDED_TOUR_DONE_KEY || "rcr_guided_tour_v3_done") === "1";
  } catch (e) {
    return false;
  }
}

function IntroFab() {
  const { tweaks } = window.useApp();
  if (tweaks.featGuidedTours === false) return null;

  const startProductIntro = () => {
    if (window.playLaunchIntro) window.playLaunchIntro();
  };

  return (
    <button
      type="button"
      className="intro-fab"
      data-tour="intro"
      onClick={startProductIntro}
      title="Product intro — full cinematic walkthrough (~60s)"
      aria-label="Play product intro"
    >
      <span className="intro-fab-icon" aria-hidden="true">▶</span>
      <span className="intro-fab-label">INTRO</span>
    </button>
  );
}

function HelpButton() {
  const { route, tweaks } = window.useApp();
  if (tweaks.featGuidedTours === false) return null;
  const [open, setOpen] = useStateH(false);
  const [step, setStep] = useStateH(0);
  const [showGuidedTourDot, setShowGuidedTourDot] = useStateH(() => !isGuidedTourDone());

  const pageName = GROUPS_MAP[route] || "This page";
  const pageIntro = PAGE_INTROS[route] || "Tips for using this screen.";

  // Reset to first step on open OR route change
  useEffectH(() => { setStep(0); }, [open, route]);

  // Morning briefing: open guide once per day on Dashboard
  useEffectH(() => {
    if (route !== "dash" || tweaks.featMorningBriefing === false) return;
    try {
      const key = "rcr_briefing_" + new Date().toISOString().slice(0, 10);
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, "1");
        const t = setTimeout(() => setOpen(true), 800);
        return () => clearTimeout(t);
      }
    } catch (e) {}
  }, [route, tweaks.featMorningBriefing]);

  // Sync GUIDE notification dot when guided tour completes / resets
  useEffectH(() => {
    const sync = () => setShowGuidedTourDot(!isGuidedTourDone());
    window.addEventListener("rcr-guided-tour-state", sync);
    return () => window.removeEventListener("rcr-guided-tour-state", sync);
  }, []);

  // Listen for external "start tour" trigger
  useEffectH(() => {
    const h = () => { setOpen(true); setStep(0); };
    window.addEventListener("rcr-start-tour", h);
    return () => window.removeEventListener("rcr-start-tour", h);
  }, []);

  const script = TOURS[route] || DEFAULT_TOUR;
  const cur = script[step];

  // Highlight + scroll target into view
  useEffectH(() => {
    document.querySelectorAll(".help-highlight").forEach(el => el.classList.remove("help-highlight"));
    if (open && cur && cur.target) {
      const el = document.querySelector(cur.target);
      if (el) {
        el.classList.add("help-highlight");
        // Scroll target into view smoothly
        el.scrollIntoView({behavior:"smooth", block:"center"});
      }
    }
    return () => document.querySelectorAll(".help-highlight").forEach(el => el.classList.remove("help-highlight"));
  }, [open, step, route, cur && cur.target]);

  const startProductIntro = () => {
    setOpen(false);
    if (window.playLaunchIntro) window.playLaunchIntro();
  };

  const startGuidedProductTour = () => {
    setOpen(false);
    if (window.startGuidedTour) window.startGuidedTour();
  };

  return (
    <>
      <button
        type="button"
        className={"help-fab" + (open ? " open" : "")}
        data-tour="guide"
        onClick={() => setOpen(o => !o)}
        title={open ? "Close page guide" : "Open page guide — plain-English help for this screen"}
        aria-label={open ? "Close guide" : "Open guide"}
      >
        {open ? (
          <span className="help-fab-label">CLOSE</span>
        ) : (
          <>
            <span className="help-fab-icon" aria-hidden="true">?</span>
            <span className="help-fab-label">GUIDE</span>
            {showGuidedTourDot && (
              <span className="help-fab-badge help-fab-badge-dot" title="Guided tour available" aria-hidden />
            )}
          </>
        )}
      </button>
      {open && cur && (
        <div className="help-popover" role="dialog" aria-label={"Guide: " + pageName}>
          <div className="help-popover-h">
            <span className="help-eyebrow">PAGE GUIDE · {pageName}</span>
            <span className="help-step">Step {step + 1} of {script.length}</span>
          </div>
          {step === 0 && (
            <p className="help-intro">{pageIntro}</p>
          )}

          <div className="help-product-intro">
            <button type="button" className="help-intro-play" onClick={startProductIntro}>
              ▶ PRODUCT INTRO
            </button>
            <span className="help-intro-meta">10-scene walkthrough · scoring, pulse, deals, alerts, War Room</span>
          </div>

          <div className="help-guided-tour-row">
            <button type="button" className="help-guided-tour-start" onClick={startGuidedProductTour}>
              ◎ START GUIDED TOUR
            </button>
            <span className="help-guided-tour-meta">Spotlight walkthrough of chrome, launchers, hub, dashboard, and territory</span>
          </div>

          <div className="help-title">{cur.title}</div>

          <div className="help-section">
            <div className="help-sub-label">{HELP_SECTIONS.what}</div>
            <div className="help-sub-body">{cur.what}</div>
          </div>
          <div className="help-section">
            <div className="help-sub-label">{HELP_SECTIONS.how}</div>
            <div className="help-sub-body">{cur.how}</div>
          </div>
          {cur.click && (
            <div className="help-section">
              <div className="help-sub-label">{HELP_SECTIONS.click}</div>
              <div className="help-sub-body">{cur.click}</div>
            </div>
          )}

          <div className="help-controls">
            <span className={"btn" + (step === 0 ? " btn-dim" : "")}
                  onClick={() => step > 0 && setStep(step-1)}>Back</span>
            <div className="help-dots">
              {script.map((_, i) => (
                <span key={i} className={"help-dot" + (i === step ? " on" : "") + (i < step ? " past" : "")}
                      onClick={() => setStep(i)} title={"Go to step " + (i + 1)}></span>
              ))}
            </div>
            {step < script.length - 1 ? (
              <span className="btn primary" onClick={() => setStep(step+1)}>Next</span>
            ) : (
              <span className="btn primary" onClick={() => setOpen(false)}>Done</span>
            )}
          </div>
        </div>
      )}
    </>
  );
}

TOURS.settings = [
  { target:".kpi-strip", title:"Try features before we build them",
    what:"A control panel for turning parts of the product on or off while we're still designing.",
    how:"Flip switches to see what the app feels like with or without a feature. Great for reviews with your team.",
    click:"Use presets like CRO Morning or New User Friendly for quick combinations." },
  { target:".settings-grid", title:"Feature groups",
    what:"Features are grouped by topic: experience, AI tools, pipeline, coaching, accessibility, and more.",
    how:"Start with everything off, then turn on one group at a time to decide what's essential for v1.",
    click:"Reset defaults returns to our recommended starting set." }
];

window.HelpButton = HelpButton;
window.IntroFab = IntroFab;
