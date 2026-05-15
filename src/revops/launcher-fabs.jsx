/* =========================================================================
   CORNER LAUNCHERS — GO · ASK · ALERTS (+ GUIDE in help.jsx)
   ========================================================================= */

const { useState, useEffect } = React;

function useAlertBadgeCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => {
      const alerts = window.RD?.ALERTS || [];
      const crit = alerts.filter((a) => a.sev === "CRIT").length;
      setCount(crit > 0 ? crit : alerts.length);
    };
    refresh();
    window.addEventListener("rcr-scoring-change", refresh);
    return () => window.removeEventListener("rcr-scoring-change", refresh);
  }, []);

  return count;
}

function GoFab() {
  const { setPalette } = window.useApp();

  return (
    <button
      type="button"
      className="launcher-fab go-fab"
      onClick={() => setPalette(true)}
      title="Go anywhere — ⌘K or /"
      aria-label="Open command palette"
    >
      <span className="launcher-fab-icon" aria-hidden="true">⌘</span>
      <span className="launcher-fab-label">GO</span>
    </button>
  );
}

function AskFab() {
  const { setAI, tweaks } = window.useApp();
  if (tweaks.featAskClaude === false) return null;

  return (
    <button
      type="button"
      className="launcher-fab ask-fab"
      onClick={() => setAI(true)}
      title="Ask Claude about this screen — ⌘J"
      aria-label="Open Ask Claude"
    >
      <span className="launcher-fab-icon" aria-hidden="true">✦</span>
      <span className="launcher-fab-label">ASK</span>
    </button>
  );
}

function AlertsFab() {
  const { setAlerts } = window.useApp();
  const count = useAlertBadgeCount();

  return (
    <button
      type="button"
      className="launcher-fab alerts-fab"
      onClick={() => setAlerts(true)}
      title={count ? `${count} alert${count !== 1 ? "s" : ""} — press A` : "Open alerts inbox — press A"}
      aria-label={count ? `Open alerts, ${count} critical or total` : "Open alerts inbox"}
    >
      <span className="launcher-fab-icon" aria-hidden="true">!</span>
      <span className="launcher-fab-label">ALERTS</span>
      {count > 0 && (
        <span className="launcher-fab-badge" aria-hidden="true">{count > 99 ? "99+" : count}</span>
      )}
    </button>
  );
}

Object.assign(window, { GoFab, AskFab, AlertsFab });
