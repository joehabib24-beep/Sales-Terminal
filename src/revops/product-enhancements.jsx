/* =========================================================================
   PRODUCT ENHANCEMENTS — role views, export, onboarding, search helpers
   ========================================================================= */

const SAVED_VIEWS = [
  { name: "Q-end commit risk", route: "deals", filter: "commit" },
  { name: "Whales > $500k", route: "deals", filter: "whales" },
  { name: "Stalled high-risk", route: "deals", filter: "stalled" },
  { name: "Renewal at-risk", route: "renewals", filter: "risk" },
  { name: "Cold reps", route: "reps", filter: "cold" },
];

const ONBOARDING_STEPS = [
  { id: "tour", label: "Take the page guide tour", doneKey: "rcr_onboard_tour" },
  { id: "role", label: "Pick your role view (top bar)", doneKey: "rcr_onboard_role" },
  { id: "display", label: "Try a display mode (Paper for board decks)", doneKey: "rcr_onboard_display" },
  { id: "alerts", label: "Open alerts and drill into one item", doneKey: "rcr_onboard_alerts" },
  { id: "search", label: "Open Launchpad with ⌘K", doneKey: "rcr_onboard_search" },
];


function ExportMenu() {
  const { route, tweaks } = window.useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".export-menu")) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const exportJson = () => {
    const snap = {
      exportedAt: new Date().toISOString(),
      route,
      displayMode: window.resolveDisplayMode ? window.resolveDisplayMode(tweaks) : "trading",
      role: window.getRoleId ? window.getRoleId() : "all",
      problemZones: window.RD.problemZones,
      dealCount: window.RD.DEALS.length,
    };
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "revops-snapshot-" + route + ".json";
    a.click();
    setOpen(false);
  };

  const copyLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("view", route);
    url.searchParams.set("role", window.getRoleId ? window.getRoleId() : "all");
    navigator.clipboard.writeText(url.toString()).catch(() => {});
    setOpen(false);
  };

  const printView = () => {
    setOpen(false);
    window.print();
  };

  return (
    <div className={"export-menu bar-group" + (open ? " expanded" : "")}>
      <div className="bar-group-head display-mode-head"
               onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
               title="Export or share this view">
        <span className="bar-group-label">Share</span>
        <span className="bar-group-caret">{open ? "▴" : "▾"}</span>
      </div>
      {open && (
        <div className="bar-group-menu display-mode-menu" style={{ minWidth: 200 }}>
          <div className="bar-group-item display-mode-item" onClick={printView}>
            <span className="display-mode-item-text"><b>Print / PDF</b><span className="dim">Use Paper mode for clean decks</span></span>
          </div>
          <div className="bar-group-item display-mode-item" onClick={copyLink}>
            <span className="display-mode-item-text"><b>Copy link</b><span className="dim">Share this screen + role</span></span>
          </div>
          <div className="bar-group-item display-mode-item" onClick={exportJson}>
            <span className="display-mode-item-text"><b>Download snapshot</b><span className="dim">JSON summary for audits</span></span>
          </div>
        </div>
      )}
    </div>
  );
}

function OnboardingChecklist() {
  const { setPalette, setAlerts } = window.useApp();
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem("rcr_onboard_dismissed") === "1"; } catch (e) { return false; }
  });
  const [done, setDone] = useState({});

  useEffect(() => {
    const next = {};
    ONBOARDING_STEPS.forEach(s => {
      try { next[s.id] = localStorage.getItem(s.doneKey) === "1"; } catch (e) { next[s.id] = false; }
    });
    setDone(next);
  }, []);

  if (dismissed) return null;
  const complete = ONBOARDING_STEPS.filter(s => done[s.id]).length;
  if (complete >= ONBOARDING_STEPS.length) return null;

  return (
    <div className="onboard-panel">
      <div className="onboard-h">
        <b>Getting started</b>
        <span className="dim">{complete}/{ONBOARDING_STEPS.length}</span>
        <span className="x" onClick={() => {
          try { localStorage.setItem("rcr_onboard_dismissed", "1"); } catch (e) {}
          setDismissed(true);
        }}>✕</span>
      </div>
      <ul className="onboard-list">
        {ONBOARDING_STEPS.map(s => (
          <li key={s.id} className={done[s.id] ? "done" : ""}>
            <span className="onboard-check">{done[s.id] ? "✓" : "○"}</span>
            <span>{s.label}</span>
            {!done[s.id] && s.id === "search" && (
              <span className="btn" style={{ marginLeft: 8 }} onClick={() => setPalette(true)}>Open</span>
            )}
            {!done[s.id] && s.id === "alerts" && (
              <span className="btn" style={{ marginLeft: 8 }} onClick={() => setAlerts(true)}>Open</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function massManagePaletteRow(setMassManage) {
  return {
    kind: "ACT",
    label: "Mass Manage — red flags & rep check-ins",
    hint: "Launchpad · manager queue",
    action: () => setMassManage(true),
  };
}

/** Mass Manage stays discoverable when the query looks manager / check-in related (not only when search is empty). */
function wantsMassManagePaletteRow(term) {
  if (!term) return true;
  if (term.length > 48) return false;
  return /mass|manag|check|huddle|1\s*:\s*1|red\s*flag|launch\s*pad|^lp$/i.test(term);
}

function buildPaletteItems(ctx) {
  const { setRoute, openPopout, setAlerts, setAI, tweaks, setMassManage } = ctx;
  const term = (ctx.q || "").toLowerCase().trim();
  const out = [];

  window.TABS.forEach(t => out.push({
    kind: "NAV", label: "Go to " + t.label, hint: t.id,
    action: () => setRoute(t.id),
  }));

  SAVED_VIEWS.forEach(v => out.push({
    kind: "VIEW", label: v.name, hint: v.route + " · saved view",
    action: () => setRoute(v.route),
  }));

  const problemActions = [
    { label: "View stalled deals", zone: "stalled" },
    { label: "View churn-risk renewals", zone: "churnRisk" },
    { label: "View cold reps", zone: "coldReps" },
    { label: "View low-ROI campaigns", zone: "lowROICampaigns" },
  ];
  problemActions.forEach(p => out.push({
    kind: "PROB", label: p.label, hint: "problem zone",
    action: () => openPopout({ kind: "problem", zone: p.zone }),
  }));

  out.push({ kind: "ACT", label: "Open alerts inbox", hint: "A", action: () => setAlerts(true) });
  if (tweaks.featAskClaude !== false) {
    out.push({ kind: "ACT", label: "Ask Claude", hint: "⌘J", action: () => setAI(true) });
  }

  if (term.length >= 1) {
    const deals = window.RD.visibleDeals ? window.RD.visibleDeals() : window.RD.DEALS;
    deals.forEach(d => out.push({
      kind: "DEAL", label: d.account + " — " + d.stage + " · " + window.RD.fmtMoney(d.amount),
      hint: d.id, action: () => openPopout({ kind: "deal", id: d.id }),
    }));
    window.RD.ACCOUNTS.forEach(a => out.push({
      kind: "ACCT", label: a.name + " · " + a.segment + " · " + window.RD.fmtMoneyShort(a.arr) + " ARR",
      hint: a.id, action: () => openPopout({ kind: "account", id: a.id }),
    }));
    const reps = window.RD.visibleReps ? window.RD.visibleReps() : window.RD.REPS;
    reps.forEach(r => out.push({
      kind: "REP", label: r.name + " · " + r.pod + " · " + Math.round(r.attainmentQ * 100) + "% att",
      hint: r.id, action: () => openPopout({ kind: "rep", id: r.id }),
    }));
    window.RD.CAMPAIGNS.forEach(c => out.push({
      kind: "CAM", label: c.name + " · " + c.status + " · pipe " + c.pipelineRatio + "×",
      hint: c.id, action: () => openPopout({ kind: "campaign", id: c.id }),
    }));
    window.RD.RENEWALS.filter(r => r.account.toLowerCase().includes(term)).slice(0, 20).forEach(r => out.push({
      kind: "RNW", label: r.account + " · churn " + r.churnSig + " · " + window.RD.fmtMoney(r.arr),
      hint: r.id, action: () => openPopout({ kind: "renewal", id: r.id }),
    }));
  }

  const mmLabel = "Mass Manage — red flags & rep check-ins";
  let result = term
    ? out.filter(it => it.label.toLowerCase().includes(term) || (it.hint && it.hint.toLowerCase().includes(term))).slice(0, 80)
    : out.slice(0, 28);

  if (typeof setMassManage === "function" && wantsMassManagePaletteRow(term)) {
    const mm = massManagePaletteRow(setMassManage);
    if (!result.some((it) => it.label === mmLabel)) {
      result = [mm, ...result].slice(0, term ? 80 : 28);
    }
  }
  return result;
}

function alertSuggestedAction(a, openPopout, setRoute, setAlerts) {
  const label = a.actionLabel || "INVESTIGATE";
  const go = (fn) => ({ label, action: () => { fn(); setAlerts(false); } });

  if (a.targetType === "deal") {
    return go(() => openPopout({ kind: "deal", id: a.targetId }));
  }
  if (a.targetType === "renewal") {
    return go(() => openPopout({ kind: "renewal", id: a.targetId }));
  }
  if (a.targetType === "rep") {
    return go(() => openPopout({ kind: "rep", id: a.targetId }));
  }
  if (a.targetType === "campaign") {
    return go(() => openPopout({ kind: "campaign", id: a.targetId }));
  }
  if (a.type === "DEAL" && a.sev !== "INFO") {
    return go(() => openPopout({ kind: "problem", zone: "stalled" }));
  }
  if (a.type === "RNW") {
    return go(() => setRoute("renewals"));
  }
  if (a.type === "REP") {
    return go(() => setRoute("coaching"));
  }
  if (a.type === "CAM") {
    return go(() => setRoute("campaigns"));
  }
  return null;
}

function CelebrationToast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    const h = (e) => {
      if (e.detail && e.detail.text) setMsg(e.detail.text);
    };
    window.addEventListener("rcr-toast", h);
    return () => window.removeEventListener("rcr-toast", h);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 4200);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return <div className="rcr-toast">{msg}</div>;
}

Object.assign(window, {
  SAVED_VIEWS, ONBOARDING_STEPS,
  ExportMenu, OnboardingChecklist, CelebrationToast,
  buildPaletteItems, alertSuggestedAction,
});
