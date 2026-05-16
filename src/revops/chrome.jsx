/* =========================================================================
   CHROME — terminal frame: top tab bar, status bar, tape, command palette,
   alerts inbox, AI command bar, popout shell, hotkey router
   ========================================================================= */

const { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } = React;

// ---------- App context: routing + popout state + tweaks ----------
const AppCtx = createContext(null);
const useApp = () => useContext(AppCtx);

const TABS = [
  // OVERVIEW
  { id: "home",         label: "Home",               group: "overview" },
  { id: "dash",         label: "Dashboard",          group: "overview" },
  { id: "warroom",      label: "War Room",           group: "overview" },
  // DEMAND
  { id: "marketing",    label: "Marketing",          group: "demand" },
  { id: "campaigns",    label: "Campaigns",          group: "demand" },
  { id: "activity",     label: "Activity",           group: "demand" },
  { id: "accounts",     label: "Accounts",           group: "demand" },
  // PIPELINE
  { id: "lifecycle",    label: "Lifecycle",          group: "pipeline" },
  { id: "deals",        label: "Deals",              group: "pipeline" },
  { id: "cohorts",      label: "Cohorts",            group: "pipeline" },
  // FORECAST
  { id: "forecast",     label: "Forecast",           group: "forecast" },
  { id: "snapshot",     label: "Forecast Snapshots", group: "forecast" },
  { id: "tmachine",     label: "Time Machine",       group: "forecast" },
  // PEOPLE
  { id: "reps",         label: "Reps",                group: "people" },
  { id: "coaching",     label: "Competency Coaching", group: "people" },
  { id: "territory",    label: "Capacity Planning",   group: "people" },
  // CUSTOMER
  { id: "renewreview",  label: "Renewal Review",     group: "customer" },
  { id: "renewals",     label: "Renewal List",       group: "customer" },
  // ADMIN
  { id: "admin",        label: "Admin",              group: "admin" },
  { id: "settings",     label: "Settings",           group: "admin" }
];

const GROUPS = [
  { id: "overview", label: "Overview" },
  { id: "demand",   label: "Demand" },
  { id: "pipeline", label: "Pipeline" },
  { id: "forecast", label: "Forecast" },
  { id: "people",   label: "People" },
  { id: "customer", label: "Customer" },
  { id: "admin",    label: "Admin" }
];

const DISPLAY_MODES = [
  { id: "trading",  label: "Trading Floor",  short: "Trading",  hint: "Amber terminal · dense monospace grid" },
  { id: "mission",  label: "Mission Control", short: "Mission", hint: "Blue glass · calmer exec-friendly layout" },
  { id: "phosphor", label: "Phosphor Desk",  short: "Phosphor", hint: "Green CRT · classic desk terminal" },
  { id: "paper",    label: "Paper · Print",  short: "Paper",    hint: "Light mode for slides and printouts" },
];

function resolveDisplayMode(tweaks) {
  const m = tweaks && tweaks.displayMode;
  if (m && DISPLAY_MODES.some(d => d.id === m)) return m;
  return tweaks && tweaks.paper ? "paper" : "trading";
}

function displayModeLabel(id) {
  return (DISPLAY_MODES.find(d => d.id === id) || DISPLAY_MODES[0]).label;
}

function loadInitialTweaks() {
  const base = { ...window.__TWEAK_DEFAULTS__ };
  try {
    const saved = localStorage.getItem("rcr_display_mode");
    if (saved && DISPLAY_MODES.some(d => d.id === saved)) {
      base.displayMode = saved;
      base.paper = saved === "paper";
    }
  } catch (e) {}
  return base;
}

function DisplayModeSelect() {
  const { tweaks, setTweaks } = useApp();
  const [open, setOpen] = useState(false);
  const mode = resolveDisplayMode(tweaks);
  const current = DISPLAY_MODES.find(d => d.id === mode) || DISPLAY_MODES[0];

  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".display-mode")) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const pick = (id) => {
    setTweaks({ displayMode: id, paper: id === "paper" });
    try { localStorage.setItem("rcr_display_mode", id); localStorage.setItem("rcr_onboard_display", "1"); } catch (e) {}
    setOpen(false);
  };

  return (
    <div className={"display-mode bar-group" + (open ? " expanded" : "")}>
      <div className="bar-group-head display-mode-head"
               onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
               title="Change how the app looks — trading floor, mission control, and more">
        <span className="display-mode-swatch" data-ui={mode} aria-hidden="true"></span>
        <span className="bar-group-label">Display</span>
        <span className="bar-group-active">· {current.short}</span>
        <span className="bar-group-caret">{open ? "▴" : "▾"}</span>
      </div>
      {open && (
        <div className="bar-group-menu display-mode-menu">
          {DISPLAY_MODES.map(d => (
            <div key={d.id}
                 className={"bar-group-item display-mode-item" + (mode === d.id ? " on" : "")}
                 onClick={() => pick(d.id)}>
              <span className="display-mode-swatch sm" data-ui={d.id} aria-hidden="true"></span>
              <span className="display-mode-item-text">
                <b>{d.label}</b>
                <span className="dim">{d.hint}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Top tab bar ---------------------------------------------------------------
function TopBar() {
  const { route, setRoute, tweaks, scope } = useApp();
  const roleId = scope?.roleId || (window.getRoleId ? window.getRoleId() : "all");
  const [openGroup, setOpenGroup] = useState(null);
  // Close dropdown when route changes or on outside click
  useEffect(() => { setOpenGroup(null); }, [route]);
  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".bar-group")) setOpenGroup(null); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const activeGroup = TABS.find(t => t.id === route)?.group;

  return (
    <div className="bar" data-tour="top-bar">
      {GROUPS.map(g => {
        const tabs = TABS.filter(t => {
          if (t.group !== g.id) return false;
          return window.isTabAllowed ? window.isTabAllowed(t.id, roleId) : true;
        });
        if (!tabs.length) return null;
        const isActive = activeGroup === g.id;
        const isOpen = openGroup === g.id;
        const activeTab = tabs.find(t => t.id === route);
        return (
          <div key={g.id} className={"bar-group tab-" + g.id + (isActive ? " on" : "") + (isOpen ? " expanded" : "")}>
            <div className="bar-group-head"
                 onClick={(e) => {
                   e.stopPropagation();
                   if (tabs.length === 1) setRoute(tabs[0].id);
                   else setOpenGroup(isOpen ? null : g.id);
                 }}>
              <span className="dot"></span>
              <span className="bar-group-label">{g.label}</span>
              {activeTab && tabs.length > 1 && <span className="bar-group-active">· {activeTab.label}</span>}
              {tabs.length > 1 && <span className="bar-group-caret">{isOpen ? "▴" : "▾"}</span>}
            </div>
            {isOpen && tabs.length > 1 && (
              <div className="bar-group-menu">
                {tabs.map(t => (
                  <div key={t.id}
                       className={"bar-group-item" + (route === t.id ? " on" : "")}
                       onClick={() => { setRoute(t.id); setOpenGroup(null); }}>
                    {t.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {window.RolePicker && <window.RolePicker />}
      {window.PersonaPicker && <window.PersonaPicker />}
      {window.ExportMenu && <window.ExportMenu />}
      <DisplayModeSelect />
      <div className="bar-spacer"></div>
      <div className="bar-meta">
        <span className="amber">Orbit</span>
        <span className="dim" style={{margin:"0 10px"}}>{new Date().toLocaleDateString()}</span>
        <span className="dim">Q2 2026 · 47d left</span>
      </div>
    </div>
  );
}

// Status bar (bottom) -------------------------------------------------------
function StatusBar() {
  const { setPalette, setAlerts, setAI, route, tweaks } = useApp();
  const pz = window.RD.problemZones;
  const drama = tweaks.featSyntheticDrama ? 1.4 : 1;
  const totalProb = Math.round((pz.stalled + pz.churnRisk + pz.coldReps + pz.lowROICampaigns) * drama);
  return (
    <div className="status">
      <div className="status-l">
        <span className="kbd">⌘K</span><span onClick={() => setPalette(true)} style={{cursor:"pointer"}}>cmd</span>
        <span className="kbd">/</span><span>search</span>
        <span className="kbd">A</span><span onClick={() => setAlerts(true)} style={{cursor:"pointer"}}>alerts</span>
        {tweaks.featAskClaude !== false && <><span className="kbd">⌘J</span><span onClick={() => setAI(true)} style={{cursor:"pointer"}}>ask claude</span></>}
        <span className="kbd">G D</span><span>deals</span>
        <span className="kbd">G F</span><span>fcst</span>
      </div>
      <div className="status-r">
        <span>VIEW · <b>{route.toUpperCase()}</b></span>
        <span className={totalProb > 12 ? "pulse-red" : ""}>PROBLEMS · <b>{totalProb}</b></span>
        <span>STALLED · <b>{Math.round(pz.stalled * drama)}</b></span>
        <span>CHURN · <b>{Math.round(pz.churnRisk * drama)}</b></span>
        <span>COLD REPS · <b>{Math.round(pz.coldReps * drama)}</b></span>
        <span>UPTIME 99.97%</span>
      </div>
    </div>
  );
}

// Tape ticker (deal-change ticker, every screen) ----------------------------
function Tape({ label = "PIPE TAPE" }) {
  const { tweaks } = useApp();
  if (tweaks.featTickerTape === false) return null;
  const events = window.RD.TAPE.concat(window.RD.TAPE); // double for seamless loop
  const colorOf = (e) => {
    if (e === "WON" || e === "ADV" || e === "EXP" || e === "RNW") return "up";
    if (e === "LOST" || e === "SLP" || e === "RSK") return "dn";
    return "fl";
  };
  return (
    <div className="tape">
      <div className="tape-label">{label}</div>
      <div className="tape-track">
        {events.map((e, i) => (
          <span key={i}>
            <b>{e.evt}</b> {e.account} ·{" "}
            <span className={colorOf(e.evt)}>
              {e.delta >= 0 ? "+" : ""}{window.RD.fmtMoneyShort(e.delta)}
            </span>{" "}
            · {e.detail}
          </span>
        ))}
      </div>
    </div>
  );
}

// Command palette -----------------------------------------------------------
function CommandPalette() {
  const { palette, setPalette, setRoute, openPopout, setAlerts, setAI, tweaks, setMassManage } = useApp();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (palette) {
      setQ(""); setSel(0);
      setTimeout(() => inputRef.current && inputRef.current.focus(), 30);
    }
  }, [palette]);

  const items = useMemo(() => {
    if (window.buildPaletteItems) {
      return window.buildPaletteItems({
        q, setRoute, openPopout, setAlerts, setAI, tweaks, setMassManage,
      });
    }
    return [];
  }, [q, tweaks.featAskClaude, setRoute, openPopout, setAlerts, setAI, setMassManage]);

  if (!palette) return null;

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(items.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
    else if (e.key === "Enter") {
      const it = items[sel];
      if (it) { try { localStorage.setItem("rcr_onboard_search", "1"); } catch (e) {} it.action(); setPalette(false); }
    } else if (e.key === "Escape") setPalette(false);
  };

  return (
    <div className="modal-back" onMouseDown={() => setPalette(false)}>
      <div className="palette" onMouseDown={e => e.stopPropagation()}>
        <div className="palette-launchpad-strip" role="region" aria-label="Launchpad shortcuts">
          <div className="palette-launchpad-strip-top">
            <span className="palette-launchpad-kicker">Launchpad</span>
            <span className="palette-launchpad-meta">⌘K · / · ⌘⇧M</span>
          </div>
          {typeof setMassManage === "function" && (
            <div className="palette-launchpad-actions">
              <button
                type="button"
                className="palette-launchpad-btn"
                onClick={() => {
                  setMassManage(true);
                  setPalette(false);
                }}
              >
                Mass manage
              </button>
            </div>
          )}
        </div>
        <div className="palette-bar">
          <span className="palette-prefix">⌘</span>
          <input ref={inputRef} value={q}
                 onChange={e => { setQ(e.target.value); setSel(0); }}
                 onKeyDown={onKey}
                 placeholder="Search deals, accounts, reps, views…"/>
          <span className="palette-hint">{items.length} match</span>
        </div>
        <div className="palette-list">
          {items.map((it, i) => (
            <div key={i} className={"palette-item" + (i === sel ? " on" : "")}
                 onMouseEnter={() => setSel(i)}
                 onClick={() => { it.action(); setPalette(false); }}>
              <span className={"palette-kind k-" + it.kind}>{it.kind}</span>
              <span className="palette-label">{it.label}</span>
              <span className="palette-hint">{it.hint}</span>
            </div>
          ))}
          {items.length === 0 && <div className="palette-empty">No matches.</div>}
        </div>
      </div>
    </div>
  );
}

// Alerts inbox slide-in -----------------------------------------------------
function AlertsInbox() {
  const { alerts, setAlerts, openPopout, setRoute } = useApp();
  const [list, setList] = useState(window.RD.ALERTS);
  useEffect(() => {
    const refresh = () => setList(window.RD.ALERTS ? window.RD.ALERTS.slice() : []);
    window.addEventListener("rcr-alerts-refresh", refresh);
    window.addEventListener("rcr-scoring-change", refresh);
    return () => {
      window.removeEventListener("rcr-alerts-refresh", refresh);
      window.removeEventListener("rcr-scoring-change", refresh);
    };
  }, []);
  const dismiss = (id) => setList(l => l.filter(a => a.id !== id));
  useEffect(() => {
    if (!alerts) return;
    if (window.applyHubAlertsFocus) {
      requestAnimationFrame(() => setTimeout(() => window.applyHubAlertsFocus(), 80));
    }
  }, [alerts]);

  if (!alerts) return null;
  const openOne = (a) => {
    try { localStorage.setItem("rcr_onboard_alerts", "1"); } catch (e) {}
    if (a.targetType === "deal") openPopout({ kind: "deal", id: a.targetId });
    else if (a.targetType === "renewal") openPopout({ kind: "renewal", id: a.targetId });
    else if (a.targetType === "rep") openPopout({ kind: "rep", id: a.targetId });
    else if (a.targetType === "campaign") openPopout({ kind: "campaign", id: a.targetId });
    setAlerts(false);
  };
  return (
    <div className="modal-back" onMouseDown={() => setAlerts(false)}>
      <div className="alerts-panel" onMouseDown={e => e.stopPropagation()}>
        <div className="alerts-h" data-hub-focus="crit">
          <span>ALERTS · <b className="amber">{list.length}</b></span>
          <span className="dim" style={{ fontSize: 10, marginLeft: 8 }}>Critical first · primary = recommended action</span>
          <span className="x" onClick={() => setAlerts(false)}>ESC ✕</span>
        </div>
        <div className="alerts-body" data-hub-focus="warn">
          {list.map(a => {
            const suggested = window.alertSuggestedAction
              ? window.alertSuggestedAction(a, openPopout, setRoute, setAlerts)
              : null;
            return (
              <div key={a.id} className={"alert sev-" + a.sev.toLowerCase()}>
                <div className="alert-l">
                  <div className="alert-top">
                    <span className={"alert-sev"}>{a.sev}</span>
                    <span className="alert-type">{a.type}</span>
                    <span className="alert-ts">{a.ts} ago</span>
                  </div>
                  <div className="alert-text">{a.text}</div>
                  {a.insight && <div className="alert-insight">{a.insight}</div>}
                </div>
                <div className="alert-r">
                  {suggested ? (
                    <span className="alert-act primary" onClick={suggested.action}>{suggested.label}</span>
                  ) : (
                    <span className="alert-act primary" onClick={() => openOne(a)}>OPEN</span>
                  )}
                  <span className="alert-act" onClick={() => openOne(a)}>DETAILS</span>
                  <span className="alert-act" onClick={() => dismiss(a.id)}>DISMISS</span>
                </div>
              </div>
            );
          })}
          {list.length === 0 && <div className="alert-empty">All clear. No outstanding alerts.</div>}
        </div>
      </div>
    </div>
  );
}

// AI command bar (real Claude) ----------------------------------------------
function AIBar() {
  const { ai, setAI, aiContext, tweaks } = useApp();
  if (tweaks.featAskClaude === false) return null;
  const [q, setQ] = useState("");
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (ai) setTimeout(() => inputRef.current && inputRef.current.focus(), 30);
  }, [ai]);

  const ask = useCallback(async () => {
    if (!q.trim() || busy) return;
    const userMsg = q.trim();
    setQ("");
    setHistory(h => [...h, { role: "user", text: userMsg }]);
    setBusy(true);

    let contextPreamble = "You are an embedded RevOps analyst inside a Bloomberg-style terminal. "
      + "Be terse, use lowercase commentary in mono-font sentences, surface specific numbers, "
      + "and end with a single suggested action prefixed 'ACTION:'. Max 6 lines.\n\n"
      + "CONTEXT:\n";

    if (aiContext) contextPreamble += JSON.stringify(aiContext, null, 0).slice(0, 1500) + "\n\n";
    else {
      const pz = window.RD.problemZones;
      contextPreamble += "Pipeline coverage 3.7x. Commit $11.4M vs target $13.5M. "
        + "Stalled deals " + pz.stalled + ", churn risk " + pz.churnRisk + ", cold reps " + pz.coldReps + ".\n\n";
    }

    try {
      const text = await window.claude.complete(contextPreamble + "QUESTION: " + userMsg);
      setHistory(h => [...h, { role: "ai", text }]);
    } catch (e) {
      setHistory(h => [...h, { role: "ai", text: "claude unreachable. fallback: pull a focused view from saved-views or filter by stage age > 30d." }]);
    }
    setBusy(false);
  }, [q, busy, aiContext]);

  if (!ai) return null;
  return (
    <div className="modal-back" onMouseDown={() => setAI(false)}>
      <div className="ai-panel" onMouseDown={e => e.stopPropagation()}>
        <div className="ai-h">
          <span>ASK CLAUDE {aiContext ? "· scoped to " + (aiContext._label || "current view") : "· global"}</span>
          <span className="x" onClick={() => setAI(false)}>ESC ✕</span>
        </div>
        <div className="ai-body">
          {history.length === 0 && (
            <div className="ai-suggest">
              <div className="ai-sg-h">Try:</div>
              <div className="ai-sg-row" onClick={() => setQ("which 5 deals are most likely to slip this quarter?")}>
                which 5 deals are most likely to slip this quarter?
              </div>
              <div className="ai-sg-row" onClick={() => setQ("summarize the biggest forecast risks in 3 bullets")}>
                summarize the biggest forecast risks in 3 bullets
              </div>
              <div className="ai-sg-row" onClick={() => setQ("which reps need coaching and why?")}>
                which reps need coaching and why?
              </div>
              <div className="ai-sg-row" onClick={() => setQ("what's our pipeline gap to make commit?")}>
                what's our pipeline gap to make commit?
              </div>
            </div>
          )}
          {history.map((m, i) => (
            <div key={i} className={"ai-msg ai-msg-" + m.role}>
              <span className="ai-msg-tag">{m.role === "user" ? "› " : "claude →"}</span>
              <span className="ai-msg-text">{m.text}</span>
            </div>
          ))}
          {busy && <div className="ai-msg ai-msg-ai"><span className="ai-msg-tag">claude →</span><span className="ai-msg-text blink">thinking…</span></div>}
        </div>
        <div className="ai-input">
          <span className="ai-prompt">›</span>
          <input ref={inputRef} value={q}
                 onChange={e => setQ(e.target.value)}
                 onKeyDown={e => { if (e.key === "Enter") ask(); else if (e.key === "Escape") setAI(false); }}
                 placeholder="ask anything about pipeline, reps, accounts, forecast…"
                 disabled={busy}/>
          <span className="ai-go" onClick={ask}>↵</span>
        </div>
      </div>
    </div>
  );
}

// Popout shell — frosted backdrop --------------------------------------------
function PopoutShell({ children }) {
  const { popout, closePopout } = useApp();
  if (!popout) return null;
  return (
    <div className="popout-back" onMouseDown={closePopout}>
      <div className="popout" onMouseDown={e => e.stopPropagation()}>
        <div className="popout-h">
          <span className="popout-h-l">{popout.kind.toUpperCase()} · {popout.id || popout.zone}</span>
          <span className="popout-h-r">
            <span className="kbd">ESC</span>
            <span className="x" onClick={closePopout}>✕</span>
          </span>
        </div>
        <div className="popout-body">{children}</div>
      </div>
    </div>
  );
}

// App provider --------------------------------------------------------------
function readInitialView() {
  try {
    return new URLSearchParams(window.location.search).get("view");
  } catch (e) {
    return null;
  }
}

function readHubUrlOpen() {
  try {
    return new URLSearchParams(window.location.search).get("hub") === "1";
  } catch (e) {
    return false;
  }
}

function AppProvider({ children }) {
  const initialView = readInitialView();
  const startOnHub = initialView === "home"
    || readHubUrlOpen()
    || (!initialView && window.getDefaultAppRoute && window.getDefaultAppRoute() === "home");

  const [route, setRouteRaw] = useState(() => {
    if (initialView && initialView !== "home" && TABS.some(t => t.id === initialView)) {
      return initialView;
    }
    return "dash";
  });
  const [hubOpen, setHubOpen] = useState(startOnHub);
  const [hubExiting, setHubExiting] = useState(false);
  const [hubBackdropRoute, setHubBackdropRoute] = useState(() => {
    if (initialView && initialView !== "home" && TABS.some(t => t.id === initialView)) {
      return initialView;
    }
    return "dash";
  });
  const [palette, setPalette] = useState(false);
  const [massManage, setMassManage] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [ai, setAI] = useState(false);
  const [aiContext, setAIContext] = useState(null);
  const [popout, setPopout] = useState(null);
  const [tweaks, setTweaksState] = useState(loadInitialTweaks);
  const [scope, setScopeState] = useState(() => {
    const roleId = window.getRoleId ? window.getRoleId() : "all";
    const personaId = window.getPersonaId ? window.getPersonaId() : "";
    return window.publishScope ? window.publishScope(roleId, personaId) : { mode: "all", roleId: "all" };
  });

  const setScope = useCallback((roleId, personaId) => {
    if (window.setRoleId) window.setRoleId(roleId);
    if (personaId !== undefined && window.setPersonaId) window.setPersonaId(personaId);
    const next = window.publishScope(roleId, personaId);
    setScopeState(next);
    return next;
  }, []);

  useEffect(() => {
    const h = (e) => setScopeState(e.detail || window.__RCR_SCOPE__);
    window.addEventListener("rcr-scope-change", h);
    return () => window.removeEventListener("rcr-scope-change", h);
  }, []);

  useEffect(() => {
    try {
      const r = new URLSearchParams(window.location.search).get("role");
      if (r && window.setRoleId) setScope(r, window.getPersonaId ? window.getPersonaId() : "");
    } catch (e) {}
  }, [setScope]);

  const setRoute = useCallback((next) => {
    if (next === "home") {
      setHubBackdropRoute((prev) => (route && route !== "home" ? route : prev));
      setHubOpen(true);
      setHubExiting(false);
      return;
    }
    setHubOpen(false);
    setHubExiting(false);
    setRouteRaw(next);
  }, [route]);

  const openHubOverlay = useCallback(() => {
    setHubBackdropRoute((prev) => (route && route !== "home" ? route : prev));
    setHubOpen(true);
    setHubExiting(false);
    if (window.syncHubUrl) {
      window.syncHubUrl(true, null, window.readHubPeriod?.() || null);
    }
  }, [route]);

  /** After the cinematic intro (Enter Orbit / skip), open the hub overlay so users land in Orbit, not a bare dashboard. */
  useEffect(() => {
    const onLaunchComplete = () => {
      openHubOverlay();
      try {
        if (window.setHomeStartPreference) window.setHomeStartPreference("home");
      } catch (e) {}
    };
    window.addEventListener("rcr-launch-complete", onLaunchComplete);
    return () => window.removeEventListener("rcr-launch-complete", onLaunchComplete);
  }, [openHubOverlay]);

  const closeHubOverlay = useCallback(() => {
    if (!hubOpen) return;
    setHubExiting(true);
    if (window.syncHubUrl) window.syncHubUrl(false);
    window.setTimeout(() => {
      setHubOpen(false);
      setHubExiting(false);
    }, 420);
  }, [hubOpen]);

  const leaveHubToRoute = useCallback((dest, opts = {}) => {
    setHubExiting(true);
    if (window.syncHubUrl) window.syncHubUrl(false);
    window.setTimeout(() => {
      setHubOpen(false);
      setHubExiting(false);
      if (dest) setRouteRaw(dest);
      if (opts.alerts) setAlerts(true);
      if (dest && window.applyHubMetricFocus) window.applyHubMetricFocus(dest);
    }, 420);
  }, []);

  useEffect(() => {
    const routes = window.visibleRoutes ? window.visibleRoutes(scope.roleId) : null;
    if (routes && routes.length && !routes.includes(route)) {
      setRouteRaw(routes.includes("home") ? "dash" : routes[0]);
    }
  }, [scope.roleId, route]);

  useEffect(() => {
    document.body.dataset.route = route || "";
    document.body.dataset.hubOverlay = hubOpen ? (hubExiting ? "closing" : "open") : "";
    if (!hubOpen && window.applyHubMetricFocus) window.applyHubMetricFocus(route);
  }, [route, hubOpen, hubExiting]);

  // pending hotkey buffer for "g d" etc
  const pendingKey = useRef("");
  const pendingT = useRef(0);

  const openPopout = useCallback((p) => {
    if (!p) return;
    if (p.kind === "rep" && p.id && window.canViewRepId && !window.canViewRepId(p.id)) {
      window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "That rep is outside your view scope." } }));
      return;
    }
    if (p.kind === "deal" && p.id) {
      const d = window.RD.findDeal(p.id);
      if (d && window.canViewDeal && !window.canViewDeal(d)) {
        window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "That deal is outside your view scope." } }));
        return;
      }
    }
    setPopout(p);
  }, []);
  const closePopout = useCallback(() => setPopout(null), []);

  const setTweaks = useCallback((updater) => {
    setTweaksState(prev => {
      const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
      try {
        window.parent.postMessage({ type: "__edit_mode_set_keys", edits: next }, "*");
      } catch (e) {}
      return next;
    });
  }, []);

  // tweaks <-> body classes
  useEffect(() => {
    const ui = resolveDisplayMode(tweaks);
    document.body.dataset.ui = ui;
    document.body.dataset.accent = tweaks.accent;
    document.body.dataset.density = tweaks.density;
    document.body.dataset.paper = ui === "paper" ? "on" : "off";
    document.body.dataset.font = tweaks.font;
    document.body.dataset.rightRail = tweaks.rightRail ? "on" : "off";
    document.body.dataset.scanlines = tweaks.scanlines ? "on" : "off";
    document.body.dataset.glow = tweaks.glow ? "on" : "off";
    const reduced = tweaks.featReducedMotion === true;
    document.body.dataset.pulse = (!reduced && tweaks.featProblemPulse !== false && tweaks.redPulse) ? "on" : "off";
    document.body.dataset.sidebar = tweaks.featFocusMode ? "off" : ((tweaks.showSidebar !== false) ? "on" : "off");
    document.body.dataset.compactKpis = tweaks.compactKpis ? "on" : "off";
    document.body.dataset.executive = tweaks.featExecutiveMode ? "on" : "off";
    document.body.dataset.syntheticDrama = tweaks.featSyntheticDrama ? "on" : "off";
    document.body.dataset.focusMode = tweaks.featFocusMode ? "on" : "off";
    document.body.dataset.largeText = tweaks.featLargerText ? "on" : "off";
    document.body.dataset.reducedMotion = reduced ? "on" : "off";
    document.body.dataset.helpContrast = tweaks.featHighContrastHelp !== false ? "on" : "off";
    document.body.dataset.colorBlind = tweaks.featColorBlindPalette ? "on" : "off";
    document.body.style.setProperty("--ticker-speed", reduced ? "9999s" : ((tweaks.tickerSpeed || 420) + "s"));
  }, [tweaks]);

  // global hotkeys
  useEffect(() => {
    const h = (e) => {
      const t = e.target;
      const inField = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

      // ⌘K palette / ⌘J ai always available
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(p => !p); return; }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        setPalette(false);
        setMassManage(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        if (tweaks.featAskClaude !== false) { e.preventDefault(); setAI(p => !p); }
        return;
      }
      if (e.key === "Escape") {
        if (popout) { closePopout(); return; }
        if (massManage) { setMassManage(false); return; }
        if (hubOpen) { closeHubOverlay(); return; }
        setPalette(false); setAlerts(false); setAI(false); return;
      }
      if (inField) return;

      if (e.key === "/") { e.preventDefault(); setPalette(true); return; }
      if (e.key.toLowerCase() === "a") { setAlerts(p => !p); return; }

      // g+letter combos
      if (e.key.toLowerCase() === "g") {
        pendingKey.current = "g";
        pendingT.current = Date.now();
        return;
      }
      if (pendingKey.current === "g" && Date.now() - pendingT.current < 1200) {
        pendingKey.current = "";
        const map = { d: "deals", f: "forecast", r: "reps", a: "accounts", c: "campaigns", n: "renewals", h: "dash", u: "home", l: "lifecycle", o: "cohorts", t: "tmachine", w: "warroom", m: "marketing", s: "snapshot", v: "activity", x: "admin", e: "settings" };
        const key = e.key.toLowerCase();
        const dest = map[key];
        const rid = window.__RCR_SCOPE__?.roleId || (window.getRoleId ? window.getRoleId() : "all");
        if (key === "u" && (!window.isTabAllowed || window.isTabAllowed("home", rid))) {
          openHubOverlay();
          return;
        }
        if (dest && (!window.isTabAllowed || window.isTabAllowed(dest, rid))) { setRoute(dest); return; }
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [popout, massManage, tweaks.featAskClaude, hubOpen, closeHubOverlay, openHubOverlay, setRoute, setMassManage, setPalette]);

  const ctx = {
    route, setRoute,
    hubOpen, hubExiting, hubBackdropRoute,
    openHubOverlay, closeHubOverlay, leaveHubToRoute,
    palette, setPalette,
    massManage, setMassManage,
    alerts, setAlerts,
    ai, setAI, aiContext, setAIContext,
    popout, openPopout, closePopout,
    tweaks, setTweaks,
    scope, setScope,
    roleId: scope.roleId,
  };

  return <AppCtx.Provider value={ctx}>{children}</AppCtx.Provider>;
}

// ---------- export to window ----------
Object.assign(window, {
  AppProvider, useApp,
  TopBar, StatusBar, Tape, CommandPalette, AlertsInbox, AIBar, PopoutShell,
  TABS, DISPLAY_MODES, resolveDisplayMode, displayModeLabel,
});
