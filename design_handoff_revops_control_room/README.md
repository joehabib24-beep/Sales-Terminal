# Handoff: RevOps Control Room

## Overview

RevOps Control Room is a Bloomberg-terminal-style command center for Chief Revenue Officers, VPs of Sales, and VPs of RevOps. It surfaces the entire revenue lifecycle — from territory planning and demand generation through opportunity progression, forecasting, win/loss, renewal, and expansion — in 18 dense, drill-everywhere screens.

The intended user is a revenue leader who wants:
- A single morning view of pipeline health
- Click-through drill-downs from any number to the underlying records
- Forecast accuracy / snapshot history (what did we call last week vs this week)
- Pre-comp territory planning that recalculates attainment live
- Per-rep competency coaching with directional guidance
- A documented, scoped data model so engineering can build for real

Aesthetic vocabulary: dense monospace + Inter, amber-on-black "trading floor" default with an optional paper-print mode, scanline/glow vibe toggles, persistent ticker, right sidebar like Gmail's app shelf.

## About the Design Files

The files in this bundle are **design references created in HTML + React (via in-browser Babel)**. They are clickable prototypes intended to show:
- Information architecture (which screens, in which order, with which content)
- Interactions (drill-downs, popouts, hover states, dropdowns, drag-and-drop)
- Visual vocabulary (typography, color, spacing, density)
- The data model required to power each view (documented in `app/screens/admin.jsx`)

**The task is to recreate these designs in the target codebase's environment** — whatever React + state management + data fetching stack the team has standardized on (Next.js + Server Components, Vite + Redux, Remix, etc.). If no environment exists yet, **Next.js 15 + TypeScript + Tailwind** is recommended.

**Do not ship the in-browser Babel + window-global pattern to production.** It's an artifact of fast prototyping. Convert each `.jsx` file into properly imported ES modules with strict types.

## Fidelity

**High fidelity.** Pixel-perfect treatment of colors, spacing, typography, and interactions. Reuse the documented design tokens exactly.

## Architecture at a Glance

```
revops-control-room/
├── src/
│   ├── app/                       # Next.js app router (or equivalent)
│   │   ├── (overview)/dash, warroom
│   │   ├── (demand)/marketing, campaigns, activity, accounts
│   │   ├── (pipeline)/lifecycle, deals, cohorts
│   │   ├── (forecast)/forecast, snapshot, tmachine
│   │   ├── (people)/reps, coaching, territory
│   │   ├── (customer)/renewreview
│   │   └── (admin)/admin
│   ├── components/
│   │   ├── chrome/                # TopBar (dropdown nav), StatusBar, Tape ticker
│   │   ├── sidebar/               # Right-rail quick launch
│   │   ├── drilldowns/            # Generic DrillPopout + drill registry
│   │   ├── popouts/               # Deal / Account / Rep / Campaign / Renewal
│   │   ├── help/                  # Walkthrough overlays per route
│   │   ├── charts/                # ConcentricRings, Waterfall, BulletBar, MiniRing, MiniSpark, BarSeries, Radar
│   │   └── kpi/                   # KpiCell, DrillTrigger
│   ├── data/                      # Data access layer — swap synth for real Salesforce
│   ├── server/                    # API routes / RPCs to warehouse
│   └── styles/                    # Tokens, terminal.css equivalents
```

## Screens / Views

### 1. Dashboard (`/dash`)
**Purpose:** Morning view. Pipeline health at a glance.
**Layout:** Top: 8-cell KPI strip → ticker → Bookings Pace banner → Pipeline Focus Gauge (4 quarter cards) → 3×2 dash card grid → 1 full-width table.
**Content:**
- KPIs: Pipeline · Commit · Best Case · Target · Win Rate · Cycle · Avg Deal · Problem Zones
- Bookings Pace: Day N of 90, AHEAD/TRACKING/BEHIND badge, $/day to-date vs $/day needed, progress bar with on-pace stripe + target tick
- Pipeline Focus Gauge: Q+0 through Q+3, each with coverage needle (red→yellow→green gradient), maturable $, target, gap, and computed action label ("ACCELERATE NEGOTIATION", "CLOSE LATE STAGE", "FIX SOURCING", "PROTECT CLOSE PATH")
- Charts: Stage Balance bars · Forecast Rings (Closed/+Commit/+Best/Pipe Cov) · ARR Heatmap (segment × region) · Pipeline Waterfall (9 movements) · Lifecycle Concentric Rings · Problem Zones list
- Bottom: Top 10 Open Deals table

### 2. War Room (`/warroom`)
**Purpose:** Cinematic QBR / forecast-call view. Auto-rotates 8 highest-stakes deals.
**Layout:** Topbar with progress strip + position dots + Pause/Next controls → huge title card → 6-step stage rail → 3-column body.
**Content:**
- Auto-rotates every 14s. Space pauses, ←/→ navigate, Esc exits to dash
- Per-deal score = (riskScore + 30) × log10(amount + 1) + stageAge × 5
- Left col: Persona coverage matrix (7 ideal roles: Economic Buyer, Champion, Exec Sponsor, User, Procurement, Legal, Security) with covered/gap/critical-gap states + stakeholder list with sentiment-colored avatars
- Middle col: Risk factor chips · 21-day activity heatmap (click any day → drill into events) · Peer benchmark vs segment
- Right col: Coaching Highlights stack (Stakeholder Map · Contract Velocity · Competitive Play · Stage Velocity · Deal Health) with Action / Body / Who / Why

### 3. Marketing (`/marketing`)
**Purpose:** Top of funnel and lead quality. Leading indicators before pipeline.
**Content:** MQL/SQL counts + conversion · ICP Fit distribution (Ideal/Good/Stretch/Poor) · Inbound vs Outbound split · 12-week lead volume sparkline · Lead→Won funnel · SDR engagement (Email/Calls/Meetings with sentiment bars) · Channel performance table

### 4. Campaigns (`/campaigns`)
**Purpose:** Per-campaign demand-source ROI sorted by pipe ratio.
**Click any row → Campaign Popout** with full funnel, channel mix, persona breakdown, sourced deals, auto-detected signals, quick actions (Duplicate / Reallocate / Pause).

### 5. Activity (`/activity`)
**Purpose:** Org-wide rep activity granularity (Gong/Outreach style).
**Content:**
- 4 highlight cards on top: Person of the Window · Messaging Champion · Coaching Target · Trend
- Aggregate banner with click-to-filter (spammers, overdue, etc.)
- Channel mix cards (Email/Call/Meeting/Social)
- Sortable per-rep table with computed Top Flag column
- Coaching recommendations list at bottom
- Horizon chips: WTD / L7D / L30D / L90D / QTD

### 6. Accounts (`/accounts`)
**Purpose:** Book of business sorted by ARR with health pills.
**Click any row → Account Popout** with ICP fit scorecard, persona coverage, 30-day activity heatmap, buying signals timeline, 12W health trend, open deals + closed history, renewal status.

### 7. Lifecycle (`/lifecycle`)
**Purpose:** End-to-end funnel from demand through renewal.
**Content:**
- KPI strip (MQL → SQL → Open → Commit → Won → Renewal Book → ARR At Risk)
- Concentric end-to-end funnel with click-through on rings + legend
- Stage-to-stage conversion bars
- 30-cell metric ladder (5 bands × 6 stages: Volume / Dollars / Velocity / Quality / vs Plan)
- Horizon buttons (WTD/QTD/L90/L12M) rescale all numbers

### 8. Deals (`/deals`)
**Purpose:** Virtualized pipeline grid.
**Features:** Sortable columns, drag to reorder, multi-select bulk actions, inline-edit cells (double-click), composing filter chips (OPEN + THIS Q + STALLED + WHALES + COMMIT), keyword search, sticky header, virtualized rows handling thousands of records.

### 9. Cohorts (`/cohorts`)
**Purpose:** Slice deals by Segment / Region / Vertical / Campaign / Pod.
**Views:** RINGS (each cohort gets a concentric funnel + 6-stat grid + 7-stage breakdown) and LEADERBOARD (ranked with shared-scale bars). Sort by Win Rate / Cycle / Won$ / Total$ / ASP / Count. Head-to-head comparison table below.

### 10. Forecast (`/forecast`)
**Purpose:** Rep-level commit/best/pipe rollup.
**Content:** Q attainment rings (with distinct color for >100%) · Forecast Accuracy strip (7-quarter called-vs-booked history) · Q waterfall · Rep callable-vs-target bullet bars · Options-chain table per rep.

### 11. Forecast Snapshots (`/snapshot`)
**Purpose:** Replay 8 weekly forecast snapshots. Detect sandbaggers and overcallers.
**Views:** ROLLUP (trend chart + composition + 3-way prior/current/projected comparison) · WEEK-OVER-WEEK (deal movements between snapshots: IN/OUT/PULL/SLIP/WON/LOST with reasons) · REP CALL HISTORY (with SANDBAG/OVERCALL/ON detection).

### 12. Time Machine (`/tmachine`)
**Purpose:** Replay last 12 weeks of pipeline with anomaly detection.
**Content:** Scrubber across 12 weeks (click any week or press Play) · stage balance snapshot · movements list · anomaly feed (multi-stage jumps, same-week amount+stage moves, push patterns, stuck deals) · trend row (cumulative wins curve, stage transitions, top movers).

### 13. Reps (`/reps`)
**Purpose:** Trader-floor tile grid sorted by attainment.
**Content:** Attainment distribution mini-rings (click to filter), top reps bullet bars, 32 rep tiles each with unique sparkline.
**Click any tile → Rep Popout** with 4-chart grid (Attainment / Activity / Pipe Gen / Win Rate), benchmarks vs team, personal funnel (clickable), Success Analysis card identifying winning patterns, red flags, time/segment/source filters.

### 14. Competency Coaching (`/coaching`)
**Purpose:** Directional team coaching across 8 sales competencies.
**Competencies:** Discovery · Multi-Threading · Negotiation · Forecast Hygiene · Competitive Play · Activity Cadence · Pipeline Gen · Customer Expansion.
**Content:** Team KPI strip · Pod filter · Radar chart overlay (team vs org benchmark) · Directional cards (Coach Here First / Celebrate & Scale) · Rep × Competency heatmap. Drill any competency → ranked rep list with Suggested Action.

### 15. Territory Planner (`/territory`)
**Purpose:** Pre-comp drag-and-drop account redistribution.
**Content:** 32 rep cards. Each card shows current quota, ARR book, account count, capacity bar, projected attainment + delta vs baseline. Drag account chips between cards → live recalc. Capacity model: ENT=12 / MM=6 / SMB=2 load units, target 100. Overloaded (>110%) gets red, undercap (<60%) gets yellow. Reset to baseline button.

### 16. Renewal Review (`/renewreview`)
**Purpose:** What's available to renew each quarter + GRR/NRR + red flags + action queue.
**Sub-tabs:** REVIEW (analytical) · RENEWAL LIST (raw book).
**Content:** Quarterly book chart with at-risk overlay · Performance bars (GRR/NRR/Coverage/At-Risk Concentration/Expansion Mix) · Top 6 red-flag accounts · Action Queue with computed Next Action (Exec Escalate / Save Play / QBR + Expansion / Usage Review) · Expansion Targets table.

### 17. Admin (`/admin`)
**Purpose:** Field dictionary + data state controls + alert driver documentation. **This is the engineering scoping bible.**
**Sections:**
- Summary stats: total fields, easy/medium/hard/smoke counts
- Data state toolbar: Revert to Dummy Data + Full Reset
- Export Template buttons (per-tab CSV) + Upload dropzone
- **Field Dictionary**: 10+ sections, ~120 fields, each with name · type · source system · feasibility (EASY / MED / HARD / SMOKE-TEST) · lineage formula · notes
- **Org Metadata**: People & Teams · Quotas & Targets · Territory Mapping · Stage Config · Deal Fields · Account Fields · Activity · Marketing · Renewals · App Config
- **Alert Drivers**: 24 alert triggers with sev / condition / inputs / owner / surface

## Cross-Cutting Components

### Drill-Down System
Generic `<DrillPopout>` that renders a sortable / filterable / CSV-exportable table.
Drill specs registered in `drilldowns.jsx` → `window.DRILLS`:
- Inline spec: `openPopout({kind:"drill", spec: {...}})`
- Named preset: `openPopout({kind:"drill", preset:"openPipe"})`

20+ pre-built drills: openPipe, weightedPipe, commitDeals, bestCase, pipelineFcst, wonQ, lostQ, byStage(stage), byForecast(cat), byRep(repId), bySegRegion(seg, reg), whales, thisQuarter, closingThisWeek, topReps, renewalsAll, arrAtRisk, campaignsActive, stalled, slipped, byCohort(dim, key, stageFilter).

Every KPI cell, chart bar, ring slice, heatmap cell, and waterfall segment is wired to drill.

### Right Sidebar (Quick Launch)
Always-visible 240px right rail (Gmail-style):
- 8-button quick-launch grid with live counts (Alerts / War Room / Closing 7d / Stalled / Churn Risk / Cold Reps / Command-K / Ask Claude)
- Critical alerts feed
- Closing This Week list
- Champion Accounts list
- Watch alerts feed
- Every item click-throughs to the underlying entity popout

### Help Walkthrough (`?` FAB)
Persistent button bottom-right. Click → sequential per-route walkthrough.
Each step: target selector → page auto-scrolls to it → element gets pulsing amber outline → popover shows **WHAT IT IS / HOW TO USE / WHEN YOU CLICK**. Progress dots + Next/Back. 16 routes have curated tours.

### Pipeline Focus Gauge
Per-quarter coverage needle. Cycle time assumptions per stage drive which deals can mature in time. Each quarter gets a computed action (ACCELERATE / CLOSE LATE STAGE / FIX SOURCING / PROTECT) and clicks through to the recommended drill.

### Tape Ticker
Persistent at top. Marquee animation, configurable speed 120-900s. Color-coded events (WON green, LOST red, SLIP yellow, ADV amber).

### Top Nav (Dropdown Headers)
7 groups: Overview · Demand · Pipeline · Forecast · People · Customer · Admin.
Group headers click → dropdown menu of full-named sub-pages. Active sub-page shown inline with the group label. Color-tinted backgrounds per group.

## Design Tokens

### Color (dark / "Trading Floor")
```
--bg:          #0a0d10
--panel:       #11161c
--panel-2:     #1a2129
--hair:        rgba(255,255,255,.06)
--hair-2:      rgba(255,255,255,.12)
--text:        #e6efff
--muted:       #a8b3c4
--dim:         #6c7a8e

--accent:      #FFB547   (amber primary)
--green:       #4ade80
--red:         #ff6b6b
--yellow:      #ffdb80
--blue:        #7DD3FC
--magenta:     #ff5fcc   (used sparingly)

/* Stage color palette */
--b1: hsl(45 90% 65%)
--b2: hsl(155 60% 55%)
--b3: hsl(190 70% 60%)
--b4: hsl(220 75% 65%)
--b5: hsl(280 60% 65%)
--b6: hsl(330 70% 65%)
```

### Color (Paper / Print mode)
```
--bg:          #f4ede0
--panel:       #ece2cf
--panel-2:     #e2d6bd
--text:        #2a2418
--muted:       #5a503e
--dim:         #8a7f6a
```

### Typography
```
--font-mono:   "JetBrains Mono", monospace
--font-sans:   "Inter", system-ui, sans-serif

Sizes used:
  9px   — eyebrow labels, letter-spacing .14em uppercase
  10px  — table headers, tiny metadata
  11px  — body table rows, default
  12px  — emphasized body
  13px  — card titles
  14px  — section subtitles
  16px  — small headline
  18-22 — KPI values
  24-44 — page hero numbers
  56    — AI score number
```

### Spacing
4 / 6 / 8 / 10 / 12 / 14 / 16 / 24 / 30 px scale. No rems.

### Borders
1px solid `var(--hair)` for subtle internal dividers, `var(--hair-2)` for stronger ones. No border-radius anywhere (this is intentional — terminal aesthetic).

### Animations
- Pulse animations on problem dots (1.4s ease-in-out infinite)
- Drill chevron transitions (.15s)
- Ring fill transitions (.3s)
- Help highlight glow (1.6s pulse)
- War Room card fade-in (.35s)
- Tape marquee (configurable 120-900s linear infinite)

## Data Model

**See `app/screens/admin.jsx` for the comprehensive field dictionary.** 120 fields across 10 object types. Each field documents source system (CRM / calc / marketing / activity / product / finance / manual) and feasibility (EASY / MED / HARD / SMOKE-TEST).

Synthetic data generator in `app/data.jsx` shows the exact shape required:
- 220 deals, 32 reps, 110 accounts, 14 campaigns, 80 renewals
- Deterministic mulberry32 RNG seeded at 7 for reload-stable demos
- `window.RD` global is the canonical data access namespace — replace with real fetchers

## Alerts Engine

**See `ALERT_DRIVERS` array in `app/screens/admin.jsx`.** 24 documented triggers across Deal / Rep / Renewal / Campaign / Org levels. Each entry: trigger condition (SQL-ish), data inputs, owner, surface/action.

This is the rules-engine specification. Implement as a scheduled job that writes to an `alerts` table consumed by the sidebar + alerts inbox.

## Integration Dependencies

Roughly ordered by build complexity:
1. **Salesforce** — Deals/Accounts/Reps/Campaigns/Contacts. Required.
2. **Salesforce stage history** — Required for stage age, slip detection, waterfall.
3. **HRIS / comp plan** — Reps, managers, quotas, hire dates, ramp status.
4. **Marketing Automation** (HubSpot/Marketo/Pardot) — Leads, MQLs, campaign membership.
5. **Outreach / Salesloft** — Sequence enrollment, completion, reply rates.
6. **Email/calendar sync** — Activity timestamps + meeting held rates.
7. **Billing system** — ARR ground truth.
8. **Product analytics** — Usage delta for churn signals.
9. **Support system** (Zendesk) — Ticket counts.
10. **Gong / Chorus** (later) — Conversation sentiment NLP.
11. **Forecast snapshot table** — Custom; required for Snapshot + Time Machine.

## What to Build First

Per the Admin tab's complexity scoping:

**Phase 1 (2-week sprint):** Dashboard + Deals + Reps. Easy fields only. Salesforce direct.

**Phase 2 (Q1):** Forecast + Forecast Snapshots. Requires snapshot table.

**Phase 3 (Q1-2):** Lifecycle + Cohorts + Marketing + Campaigns. Multi-system join.

**Phase 4 (Q2):** Activity + Coaching + Territory + Renewal Review. Requires Outreach/Gong integration.

**Phase 5 (Q3):** Time Machine + War Room + Admin metadata UI.

Sidebar, Help, AI bar, Pipeline Focus Gauge come for free with each phase.

## Files in this Bundle

```
app/
├── chrome.jsx           — Top bar (dropdown nav), Status bar, Tape ticker, Command Palette, Alerts Inbox, AI bar, Popout shell, AppProvider, hotkeys
├── main.jsx             — Route → screen mapping
├── data.jsx             — Synthetic data generator (replace with real fetchers)
├── drilldowns.jsx       — DrillPopout component + DRILLS preset registry + KpiCell + DrillTrigger
├── pipeline-focus.jsx   — Pipeline Focus Gauge
├── help.jsx             — Help walkthrough overlay + TOURS scripts per route
├── sidebar.jsx          — Right-rail Quick Launch
├── popouts.jsx          — Deal popout (the showpiece)
├── popouts-rich.jsx     — Account / Campaign / Rep popouts (rich versions) + DealAIScore + DealValuation + RepSuccessAnalysis
├── tweaks.jsx           — Tweak defaults
├── tweaks-mount.jsx     — Tweaks panel UI
├── tweaks-panel.jsx     — TweaksPanel / TweakSection / TweakSlider / TweakToggle / TweakRadio components
├── terminal.css         — Base styles, layout shell, tape, command palette, alerts inbox, AI bar
├── screens.css          — Forecast rings, waterfall, funnel, heatmap, ladder, bullet bars, etc.
├── new-surfaces.css     — Cohorts, War Room, Time Machine
├── new-screens.css      — Renewal Review, Marketing, Forecast Snapshot
├── popouts-rich.css     — ICP bars, persona coverage, AI score card, signals, etc.
└── additions.css        — Drill chevrons, tab groups, pipeline focus, activity, admin, help, sidebar, coaching, territory

app/screens/
├── deals.jsx            — Virtualized pipeline grid
├── other.jsx            — Forecast, Reps, Accounts, Campaigns, Renewals, Dash (will be split during code rewrite)
├── lifecycle.jsx        — Lifecycle funnel + metric ladder
├── cohorts.jsx          — Cohort analysis (rings + leaderboard)
├── warroom.jsx          — Auto-rotating deal cards
├── tmachine.jsx         — Pipeline Time Machine + anomaly feed
├── snapshot.jsx         — Forecast snapshot history
├── renewreview.jsx      — Renewal Review
├── marketing.jsx        — Marketing performance
├── activity.jsx         — Rep activity granularity
├── coaching.jsx         — Competency Coaching
├── territory.jsx        — Territory Planner (drag-and-drop)
└── admin.jsx            — Field dictionary + Org Metadata + Alert Drivers + Export/Upload
```

## Implementation Tips

- **Split `other.jsx`** into separate files per screen during port. It currently contains Dash/Forecast/Reps/Accounts/Campaigns/Renewals because they share helper components — extract those helpers (Ring, Waterfall, ConcentricRings, MiniRing, BulletBar, ForecastAccuracyStrip, BookingsPace) into a shared `charts/` directory.
- **`window.*` globals are temporary.** All the `Object.assign(window, {...})` exports at the end of each file should become proper ES module exports.
- **The drill registry pattern is great** — port it directly. A typed `DrillSpec` interface + a registry keyed by string preset name is the right abstraction.
- **Pipeline Focus Gauge cycle assumptions** are hardcoded — make these tunable per tenant (see `STAGE_CYCLE` constant in `pipeline-focus.jsx`).
- **Help tours are coupled to CSS selectors** — when refactoring components, make sure selectors still match. Consider replacing selectors with `data-tour-target="dash-kpis"` attributes.
- **The synthetic risk score, AI score, valuation, and competency scores** are heuristic formulas in the prototypes. In production these should be ML models with proper training data — fall back to the heuristics as MVP.
- **Sidebar layout uses CSS grid** with `grid-template-areas` to lay out bar/content/sidebar/status. Keep this; it's clean.
- **Paper mode (light)** is a body data-attribute toggle. Audit all hardcoded `#000` / `#fff` / `rgba(0,0,0,…)` instances and route through tokens.

## Out of Scope for Initial Build

- Real-time websocket updates (currently the data is static-on-load)
- Multi-tenancy / RBAC
- Mobile responsive layouts (this is desktop-first by design)
- Internationalization
- Accessibility audit (terminal aesthetic uses dense type — needs review against WCAG)
- The AI bar's claude.complete() calls (you'll want a proper backend proxy with auth, rate limiting, prompt logging)

## Brand Assets

No external brand assets are used. All typography is Google Fonts (JetBrains Mono + Inter). All colors are CSS custom properties. The "amber on dark" palette is generic — adjust to client brand at production.
