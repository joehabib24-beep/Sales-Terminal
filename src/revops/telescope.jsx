/* =========================================================================
   TELESCOPE — forward-quarter outlook + course corrections (bottom-right)
   ========================================================================= */

const { useState, useEffect, useMemo, useRef } = React;
const { createPortal } = window.ReactDOM;

function quarterAfter(q, y) {
  if (q >= 4) return { q: 1, y: y + 1 };
  return { q: q + 1, y };
}

function currentQuarterMeta() {
  const d = new Date();
  const m = d.getMonth();
  const q = Math.floor(m / 3) + 1;
  const y = d.getFullYear();
  return { q, y };
}

function formatQ(meta) {
  return `Q${meta.q} ${meta.y}`;
}

function useTelescopeSignals() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener("rcr-scoring-change", bump);
    return () => window.removeEventListener("rcr-scoring-change", bump);
  }, []);
  return useMemo(() => {
    const alerts = window.RD?.ALERTS || [];
    const crit = alerts.filter((a) => a.sev === "CRIT").length;
    const warn = alerts.filter((a) => a.sev === "WARN").length;
    const pz = window.RD?.problemZones || [];
    const deals = window.RD?.DEALS?.length ?? 0;
    return { alerts, crit, warn, pzCount: pz.length, deals };
  }, [tick]);
}

function buildRecommendations(signals, setRoute, setAlerts) {
  const out = [];
  if (signals.crit > 0) {
    out.push({
      id: "crit",
      title: "Stabilize critical risk",
      body: `${signals.crit} critical alert(s) are skewing the forward quarter. Triage before reforecasting.`,
      actionLabel: "Open alerts",
      onAction: () => {
        setAlerts(true);
      },
    });
  } else if (signals.warn > 2) {
    out.push({
      id: "warn",
      title: "Clear warning backlog",
      body: `${signals.warn} warnings suggest drift in execution—resolve the top themes this week.`,
      actionLabel: "Open alerts",
      onAction: () => setAlerts(true),
    });
  }
  if (signals.pzCount > 0) {
    out.push({
      id: "pz",
      title: "Rebalance problem zones",
      body: `${signals.pzCount} problem zone(s) on the dashboard—address coverage before pushing pipeline targets.`,
      actionLabel: "Go to Dashboard",
      onAction: () => setRoute("dash"),
    });
  }
  out.push({
    id: "forecast",
    title: "Pressure-test the forecast",
    body: "Roll next-quarter assumptions with reps; lock coverage before commit week.",
    actionLabel: "Open Forecast",
    onAction: () => setRoute("forecast"),
  });
  out.push({
    id: "renewals",
    title: "Protect NRR in the next renewal wave",
    body: "Pull forward success plays for at-risk accounts before the quarter turns.",
    actionLabel: "Open Renewals",
    onAction: () => setRoute("renewals"),
  });
  if (signals.deals > 0) {
    out.push({
      id: "deals",
      title: "De-risk late-stage commits",
      body: "Fewer hero deals, more verified next steps—improves quarter+1 predictability.",
      actionLabel: "Open Deals",
      onAction: () => setRoute("deals"),
    });
  }
  return out.slice(0, 5);
}

function TelescopeFab() {
  const { tweaks, setRoute, setAlerts } = window.useApp();
  const [open, setOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const rootRef = useRef(null);
  const actionPortalRef = useRef(null);
  const confirmBtnRef = useRef(null);
  const signals = useTelescopeSignals();

  const { outlookQ1, outlookQ2, outlookBody } = useMemo(() => {
    const cur = currentQuarterMeta();
    const q1 = quarterAfter(cur.q, cur.y);
    const q2 = quarterAfter(q1.q, q1.y);
    const tail =
      signals.crit > 0
        ? "Critical alerts are the dominant drag on confidence—clearing them lifts the baseline outlook."
        : signals.warn > 0
          ? "Warnings are manageable but widen forecast bands for the next two quarters."
          : "No critical noise in the alert stream—outlook follows current pipeline and retention momentum.";
    const body = `From today’s snapshot, the baseline path points to ${formatQ(q1)} holding if execution stays steady, with ${formatQ(
      q2,
    )} sensitive to coverage and renewal timing. ${tail}`;
    return { outlookQ1: formatQ(q1), outlookQ2: formatQ(q2), outlookBody: body };
  }, [signals.crit, signals.warn]);

  const recs = useMemo(
    () => buildRecommendations(signals, setRoute, setAlerts),
    [signals, setRoute, setAlerts],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (pendingAction) setPendingAction(null);
      else setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, pendingAction]);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (rootRef.current?.contains(e.target)) return;
      if (actionPortalRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown, true);
    return () => document.removeEventListener("mousedown", onMouseDown, true);
  }, [open]);

  useEffect(() => {
    if (!pendingAction) return undefined;
    const t = window.requestAnimationFrame(() => {
      confirmBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(t);
  }, [pendingAction]);

  const openActionGate = (gate) => {
    setPendingAction({
      id: gate.id,
      title: gate.title,
      body: gate.body,
      confirmLabel: gate.confirmLabel,
      run: gate.run,
    });
  };

  const cancelPending = () => setPendingAction(null);

  const confirmPending = () => {
    if (!pendingAction) return;
    try {
      pendingAction.run();
    } finally {
      setPendingAction(null);
      setOpen(false);
    }
  };

  const actionPortal =
    open &&
    pendingAction &&
    typeof document !== "undefined" &&
    createPortal(
      <div className="telescope-action-portal" ref={actionPortalRef}>
        <div
          className="telescope-action-scrim"
          role="presentation"
          aria-hidden="true"
          onMouseDown={(e) => {
            e.preventDefault();
            cancelPending();
          }}
        />
        <div
          className="telescope-action-pop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="telescope-action-title"
          aria-describedby="telescope-action-body"
        >
          <p className="telescope-action-eyebrow">Telescope</p>
          <h3 id="telescope-action-title" className="telescope-action-title">
            {pendingAction.title}
          </h3>
          <p id="telescope-action-body" className="telescope-action-body">
            {pendingAction.body}
          </p>
          <div className="telescope-action-actions">
            <button type="button" className="telescope-action-secondary" onClick={cancelPending}>
              Cancel
            </button>
            <button ref={confirmBtnRef} type="button" className="telescope-action-primary" onClick={confirmPending}>
              {pendingAction.confirmLabel}
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );

  if (tweaks.featTelescope === false) return null;

  return (
    <div className="telescope-root" ref={rootRef}>
      <div className="telescope-fab-wrap">
        <span className="telescope-fab-halo" aria-hidden="true" />
        <span className="telescope-fab-halo telescope-fab-halo--delay" aria-hidden="true" />
        <button
          type="button"
          className={"launcher-fab telescope-fab" + (open ? " open" : "")}
          data-tour="telescope"
          onClick={() => setOpen((o) => !o)}
          title={open ? "Close Telescope" : "Telescope — forward quarters and course corrections"}
          aria-label={open ? "Close Telescope" : "Open Telescope — forward outlook"}
          aria-expanded={open}
        >
          <span className="telescope-fab-inner">
            <span className="launcher-fab-icon telescope-fab-glyph" aria-hidden="true">
              ◉
            </span>
            <span className="telescope-fab-copy">
              <span className="launcher-fab-label telescope-fab-title">{open ? "Close" : "Telescope"}</span>
              {!open && <span className="telescope-fab-kicker">Forward outlook</span>}
            </span>
          </span>
          {!open && signals.crit > 0 && (
            <span className="launcher-fab-badge" aria-hidden="true">
              {signals.crit > 99 ? "99+" : signals.crit}
            </span>
          )}
        </button>
      </div>
      {open && (
        <div
          className="telescope-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="telescope-title"
        >
          <div className="telescope-panel-h">
            <div className="telescope-panel-h-text">
              <span className="telescope-eyebrow">Forward outlook</span>
              <h2 id="telescope-title" className="telescope-title">
                Telescope
              </h2>
            </div>
            <button type="button" className="telescope-close" onClick={() => setOpen(false)}>
              Esc
            </button>
          </div>
          <div className="telescope-section">
            <h4>Next quarters</h4>
            <p className="telescope-outlook">
              <strong>
                {outlookQ1} → {outlookQ2}
              </strong>
              <br />
              {outlookBody}
            </p>
          </div>
          <div className="telescope-section">
            <h4>Course corrections</h4>
            <ul className="telescope-recs">
              {recs.map((r) => (
                <li key={r.id} className="telescope-rec">
                  <span className="telescope-rec-k">{r.title}</span>
                  <span className="telescope-rec-v">{r.body}</span>
                  <button
                    type="button"
                    onClick={() =>
                      openActionGate({
                        id: r.id,
                        title: r.title,
                        body: r.body,
                        confirmLabel: r.actionLabel,
                        run: r.onAction,
                      })
                    }
                  >
                    {r.actionLabel}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="telescope-section">
            <h4>Related tools</h4>
            <div className="telescope-tools">
              <button
                type="button"
                onClick={() =>
                  openActionGate({
                    id: "tool-forecast",
                    title: "Open Forecast",
                    body: "Leave Telescope and jump to the Forecast workspace.",
                    confirmLabel: "Go to Forecast",
                    run: () => setRoute("forecast"),
                  })
                }
              >
                Forecast
              </button>
              <button
                type="button"
                onClick={() =>
                  openActionGate({
                    id: "tool-tmachine",
                    title: "Open Time Machine",
                    body: "Leave Telescope and open Time Machine for scenario replays.",
                    confirmLabel: "Open Time Machine",
                    run: () => setRoute("tmachine"),
                  })
                }
              >
                Time Machine
              </button>
              <button
                type="button"
                onClick={() =>
                  openActionGate({
                    id: "tool-snapshot",
                    title: "Open Snapshots",
                    body: "Leave Telescope and browse saved snapshots.",
                    confirmLabel: "Open Snapshots",
                    run: () => setRoute("snapshot"),
                  })
                }
              >
                Snapshots
              </button>
            </div>
          </div>
        </div>
      )}
      {actionPortal}
    </div>
  );
}

Object.assign(window, { TelescopeFab });
