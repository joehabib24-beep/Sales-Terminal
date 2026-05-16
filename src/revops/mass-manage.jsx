/* =========================================================================
   MASS MANAGE — manager / RevOps checklist for red flags & rep check-ins
   ========================================================================= */

const { useState, useEffect, useMemo, useCallback } = React;

const MASS_MANAGE_STORAGE_KEY = "rcr_mass_manage_selected";

function loadSelectedSet() {
  try {
    const raw = sessionStorage.getItem(MASS_MANAGE_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (e) {
    return new Set();
  }
}

function saveSelectedSet(set) {
  try {
    sessionStorage.setItem(MASS_MANAGE_STORAGE_KEY, JSON.stringify([...set]));
  } catch (e) {}
}

function alertOwnerHint(a) {
  if (a.targetType === "rep" && a.targetId && window.RD?.findRep) {
    const r = window.RD.findRep(a.targetId);
    return r ? `Rep owner: ${r.name} · ${r.pod}` : "Rep follow-up";
  }
  if (a.targetType === "deal" && a.targetId && window.RD?.findDeal) {
    const d = window.RD.findDeal(a.targetId);
    return d ? `Deal owner: ${d.owner}` : "Deal review";
  }
  if (a.targetType === "renewal") return "CS / renewals manager";
  if (a.targetType === "campaign") return "Demand gen lead";
  return "Manager review";
}

function buildRows() {
  const rows = [];
  const seenRep = new Set();
  const alerts = (window.RD?.ALERTS || []).filter((a) => a.sev === "CRIT" || a.sev === "WARN");
  alerts.forEach((a) => {
    rows.push({
      id: "alert:" + a.id,
      kind: "alert",
      alert: a,
      title: `${a.sev} · ${a.type}`,
      subtitle: a.text,
      hint: alertOwnerHint(a),
    });
    if (a.targetType === "rep" && a.targetId) seenRep.add(a.targetId);
  });

  const reps = window.RD?.visibleReps ? window.RD.visibleReps() : window.RD?.REPS || [];
  reps
    .filter((r) => r.ramped && r.attainmentQ < 0.55 && !seenRep.has(r.id))
    .slice(0, 12)
    .forEach((r) => {
      rows.push({
        id: "repcold:" + r.id,
        kind: "rep",
        rep: r,
        title: "Cold trajectory · " + r.name,
        subtitle: `Att ${Math.round(r.attainmentQ * 100)}% · coverage ${r.pipelineCoverage}× · ${r.lastWonDays}d since won`,
        hint: `Pod ${r.pod} · queue 1:1`,
      });
    });

  return rows;
}

function MassManagePanel() {
  const { massManage, setMassManage, openPopout, setRoute } = window.useApp();
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState(() => loadSelectedSet());

  useEffect(() => {
    if (!massManage) return undefined;
    const bump = () => setTick((t) => t + 1);
    window.addEventListener("rcr-scoring-change", bump);
    window.addEventListener("rcr-alerts-refresh", bump);
    return () => {
      window.removeEventListener("rcr-scoring-change", bump);
      window.removeEventListener("rcr-alerts-refresh", bump);
    };
  }, [massManage]);

  const rows = useMemo(() => buildRows(), [tick, massManage]);

  const toggle = useCallback((id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveSelectedSet(next);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    const next = new Set(rows.map((r) => r.id));
    saveSelectedSet(next);
    setSelected(next);
  }, [rows]);

  const clearSel = useCallback(() => {
    saveSelectedSet(new Set());
    setSelected(new Set());
  }, []);

  const openRow = useCallback(
    (row) => {
      if (row.kind === "alert") {
        const a = row.alert;
        if (a.targetType === "deal") openPopout({ kind: "deal", id: a.targetId });
        else if (a.targetType === "renewal") openPopout({ kind: "renewal", id: a.targetId });
        else if (a.targetType === "rep") openPopout({ kind: "rep", id: a.targetId });
        else if (a.targetType === "campaign") openPopout({ kind: "campaign", id: a.targetId });
        else if (a.type === "DEAL") openPopout({ kind: "problem", zone: "stalled" });
        else setRoute("dash");
      } else if (row.kind === "rep") {
        openPopout({ kind: "rep", id: row.rep.id });
      }
    },
    [openPopout, setRoute],
  );

  const logQueue = useCallback(() => {
    const n = [...selected].filter((id) => rows.some((r) => r.id === id)).length;
    window.dispatchEvent(
      new CustomEvent("rcr-toast", {
        detail: {
          text:
            n === 0
              ? "Select items to include in your check-in queue."
              : `Check-in queue (${n}) — copy sent to clipboard (demo).`,
        },
      }),
    );
    if (n > 0) {
      const lines = rows
        .filter((r) => selected.has(r.id))
        .map((r) => `[ ] ${r.title} — ${r.subtitle}`);
      try {
        navigator.clipboard.writeText(["Manager check-in queue", ...lines, ""].join("\n"));
      } catch (e) {}
    }
  }, [rows, selected]);

  if (!massManage) return null;

  return (
    <div className="modal-back" onMouseDown={() => setMassManage(false)}>
      <div className="mass-manage-panel" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Mass Manage">
        <div className="mass-manage-h">
          <div>
            <span className="mass-manage-eyebrow">Launchpad</span>
            <span className="mass-manage-title">Mass Manage</span>
            <span className="mass-manage-sub">Red flags & rep check-ins — tick what to cover in 1:1s or team huddles.</span>
          </div>
          <button type="button" className="mass-manage-x" onClick={() => setMassManage(false)}>
            ESC ✕
          </button>
        </div>
        <div className="mass-manage-toolbar">
          <button type="button" className="mass-manage-btn" onClick={selectAll}>
            Select all
          </button>
          <button type="button" className="mass-manage-btn mass-manage-btn-dim" onClick={clearSel}>
            Clear checks
          </button>
          <span className="mass-manage-count">
            {selected.size} queued
          </span>
        </div>
        <div className="mass-manage-body">
          {rows.length === 0 ? (
            <div className="mass-manage-empty">No critical or warning items right now. Nice.</div>
          ) : (
            rows.map((row) => (
              <div key={row.id} className={"mass-manage-row" + (selected.has(row.id) ? " is-on" : "")}>
                <label className="mass-manage-check">
                  <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
                </label>
                <div className="mass-manage-row-main">
                  <div className="mass-manage-row-title">{row.title}</div>
                  <div className="mass-manage-row-sub">{row.subtitle}</div>
                  <div className="mass-manage-row-hint">{row.hint}</div>
                </div>
                <button type="button" className="mass-manage-open" onClick={() => openRow(row)}>
                  Open
                </button>
              </div>
            ))
          )}
        </div>
        <div className="mass-manage-foot">
          <button type="button" className="mass-manage-primary" onClick={logQueue}>
            Build check-in list
          </button>
          <span className="mass-manage-foot-hint">Selections persist for this session.</span>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { MassManagePanel });
