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
  { id: "territory",    label: "Territory Planner",   group: "people" },
  // CUSTOMER
  { id: "renewreview",  label: "Renewal Review",     group: "customer" },
  // ADMIN
  { id: "admin",        label: "Admin",              group: "admin" }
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

// Top tab bar ---------------------------------------------------------------
function TopBar() {
  const { route, setRoute, tweaks } = useApp();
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
    <div className="bar">
      {GROUPS.map(g => {
        const tabs = TABS.filter(t => t.group === g.id);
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
      <div className="bar-spacer"></div>
      <div className="bar-meta">
        <span className="amber">RevOps Control Room</span>
        <span className="dim" style={{margin:"0 10px"}}>{new Date().toLocaleDateString()}</span>
        <span className="dim">Q2 2026 · 47d left</span>
      </div>
    </div>
  );
}

// Status bar (bottom) -------------------------------------------------------
function StatusBar() {
  const { setPalette, setAlerts, setAI, route } = useApp();
  const pz = window.RD.problemZones;
  const totalProb = pz.stalled + pz.churnRisk + pz.coldReps + pz.lowROICampaigns;
  return (
    <div className="status">
      <div className="status-l">
        <span className="kbd">⌘K</span><span onClick={() => setPalette(true)} style={{cursor:"pointer"}}>cmd</span>
        <span className="kbd">/</span><span>search</span>
        <span className="kbd">A</span><span onClick={() => setAlerts(true)} style={{cursor:"pointer"}}>alerts</span>
        <span className="kbd">⌘J</span><span onClick={() => setAI(true)} style={{cursor:"pointer"}}>ask claude</span>
        <span className="kbd">G D</span><span>deals</span>
        <span className="kbd">G F</span><span>fcst</span>
      </div>
      <div className="status-r">
        <span>VIEW · <b>{route.toUpperCase()}</b></span>
        <span className={totalProb > 12 ? "pulse-red" : ""}>PROBLEMS · <b>{totalProb}</b></span>
        <span>STALLED · <b>{pz.stalled}</b></span>
        <span>CHURN · <b>{pz.churnRisk}</b></span>
        <span>COLD REPS · <b>{pz.coldReps}</b></span>
        <span>UPTIME 99.97%</span>
      </div>
    </div>
  );
}

// Tape ticker (deal-change ticker, every screen) ----------------------------
function Tape({ label = "PIPE TAPE" }) {
  const { tweaks } = useApp();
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
  const { palette, setPalette, setRoute, openPopout, setAlerts, setAI } = useApp();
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
    const term = q.toLowerCase().trim();
    const out = [];
    // navigation
    TABS.forEach(t => out.push({
      kind: "NAV", label: "Go to " + t.label, hint: t.id,
      action: () => setRoute(t.id)
    }));
    // saved views
    [
      ["Q-end commit risk", "deals"],
      ["Whales > $500k", "deals"],
      ["Pod A — outbound", "deals"],
      ["Renewal at-risk", "renewals"],
      ["Ramp cohort B", "reps"]
    ].forEach(([n, r]) => out.push({
      kind: "VIEW", label: n, hint: "saved view",
      action: () => setRoute(r)
    }));
    // global actions
    out.push({ kind: "ACT", label: "Open alerts inbox", hint: "A", action: () => setAlerts(true) });
    out.push({ kind: "ACT", label: "Ask Claude", hint: "⌘J", action: () => setAI(true) });
    // entities (deals + accounts + reps)
    if (term.length >= 1) {
      window.RD.DEALS.forEach(d => out.push({
        kind: "DEAL", label: d.account + " — " + d.stage + " · " + window.RD.fmtMoney(d.amount),
        hint: d.id, action: () => openPopout({ kind: "deal", id: d.id })
      }));
      window.RD.ACCOUNTS.forEach(a => out.push({
        kind: "ACCT", label: a.name + " · " + a.segment + " · " + window.RD.fmtMoneyShort(a.arr) + " ARR",
        hint: a.id, action: () => openPopout({ kind: "account", id: a.id })
      }));
      window.RD.REPS.forEach(r => out.push({
        kind: "REP", label: r.name + " · " + r.pod + " · " + Math.round(r.attainmentQ * 100) + "% att",
        hint: r.id, action: () => openPopout({ kind: "rep", id: r.id })
      }));
    }
    return term ? out.filter(it => it.label.toLowerCase().includes(term) || it.hint.toLowerCase().includes(term)).slice(0, 60) : out.slice(0, 18);
  }, [q]);

  if (!palette) return null;

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(items.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
    else if (e.key === "Enter") {
      const it = items[sel];
      if (it) { it.action(); setPalette(false); }
    } else if (e.key === "Escape") setPalette(false);
  };

  return (
    <div className="modal-back" onMouseDown={() => setPalette(false)}>
      <div className="palette" onMouseDown={e => e.stopPropagation()}>
        <div className="palette-bar">
          <span className="palette-prefix">⌘</span>
          <input ref={inputRef} value={q}
                 onChange={e => { setQ(e.target.value); setSel(0); }}
                 onKeyDown={onKey}
                 placeholder="Search deals, accounts, reps, views, actions…"/>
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
  const { alerts, setAlerts, openPopout } = useApp();
  const [list, setList] = useState(window.RD.ALERTS);
  const dismiss = (id) => setList(l => l.filter(a => a.id !== id));
  if (!alerts) return null;
  return (
    <div className="modal-back" onMouseDown={() => setAlerts(false)}>
      <div className="alerts-panel" onMouseDown={e => e.stopPropagation()}>
        <div className="alerts-h">
          <span>ALERTS · <b className="amber">{list.length}</b></span>
          <span className="x" onClick={() => setAlerts(false)}>ESC ✕</span>
        </div>
        <div className="alerts-body">
          {list.map(a => (
            <div key={a.id} className={"alert sev-" + a.sev.toLowerCase()}>
              <div className="alert-l">
                <div className="alert-top">
                  <span className={"alert-sev"}>{a.sev}</span>
                  <span className="alert-type">{a.type}</span>
                  <span className="alert-ts">{a.ts} ago</span>
                </div>
                <div className="alert-text">{a.text}</div>
              </div>
              <div className="alert-r">
                <span className="alert-act" onClick={() => {
                  if (a.targetType === "deal") openPopout({ kind: "deal", id: a.targetId });
                  else if (a.targetType === "renewal") openPopout({ kind: "renewal", id: a.targetId });
                  else if (a.targetType === "rep") openPopout({ kind: "rep", id: a.targetId });
                  else if (a.targetType === "campaign") openPopout({ kind: "campaign", id: a.targetId });
                  setAlerts(false);
                }}>OPEN</span>
                <span className="alert-act" onClick={() => dismiss(a.id)}>DISMISS</span>
              </div>
            </div>
          ))}
          {list.length === 0 && <div className="alert-empty">All clear. No outstanding alerts.</div>}
        </div>
      </div>
    </div>
  );
}

// AI command bar (real Claude) ----------------------------------------------
function AIBar() {
  const { ai, setAI, aiContext } = useApp();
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
function AppProvider({ children }) {
  const [route, setRoute] = useState("dash");
  const [palette, setPalette] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [ai, setAI] = useState(false);
  const [aiContext, setAIContext] = useState(null);
  const [popout, setPopout] = useState(null);
  const [tweaks, setTweaksState] = useState(window.__TWEAK_DEFAULTS__);

  // pending hotkey buffer for "g d" etc
  const pendingKey = useRef("");
  const pendingT = useRef(0);

  const openPopout = useCallback((p) => setPopout(p), []);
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
    document.body.dataset.accent = tweaks.accent;
    document.body.dataset.density = tweaks.density;
    document.body.dataset.paper = tweaks.paper ? "on" : "off";
    document.body.dataset.font = tweaks.font;
    document.body.dataset.rightRail = tweaks.rightRail ? "on" : "off";
    document.body.dataset.scanlines = tweaks.scanlines ? "on" : "off";
    document.body.dataset.glow = tweaks.glow ? "on" : "off";
    document.body.dataset.pulse = tweaks.redPulse ? "on" : "off";
    document.body.dataset.sidebar = (tweaks.showSidebar !== false) ? "on" : "off";
    document.body.dataset.compactKpis = tweaks.compactKpis ? "on" : "off";
    document.body.style.setProperty("--ticker-speed", (tweaks.tickerSpeed || 420) + "s");
  }, [tweaks]);

  // global hotkeys
  useEffect(() => {
    const h = (e) => {
      const t = e.target;
      const inField = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

      // ⌘K palette / ⌘J ai always available
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(p => !p); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setAI(p => !p); return; }
      if (e.key === "Escape") {
        if (popout) { closePopout(); return; }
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
        const map = { d: "deals", f: "forecast", r: "reps", a: "accounts", c: "campaigns", n: "renewals", h: "dash", l: "lifecycle", o: "cohorts", t: "tmachine", w: "warroom", m: "marketing", s: "snapshot", v: "activity", x: "admin" };
        if (map[e.key.toLowerCase()]) { setRoute(map[e.key.toLowerCase()]); return; }
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [popout]);

  const ctx = {
    route, setRoute,
    palette, setPalette,
    alerts, setAlerts,
    ai, setAI, aiContext, setAIContext,
    popout, openPopout, closePopout,
    tweaks, setTweaks
  };

  return <AppCtx.Provider value={ctx}>{children}</AppCtx.Provider>;
}

// ---------- export to window ----------
Object.assign(window, {
  AppProvider, useApp,
  TopBar, StatusBar, Tape, CommandPalette, AlertsInbox, AIBar, PopoutShell,
  TABS
});
