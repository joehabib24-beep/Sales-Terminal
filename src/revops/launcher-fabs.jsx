/* =========================================================================
   BOTTOM-LEFT LAUNCHERS — LAUNCH (Launchpad) · ASK · ALERTS (+ GUIDE in help.jsx)
   ========================================================================= */

const { useState, useEffect } = React;

function syncAppBottomDockCssVars() {
  const root = document.documentElement;
  const left = document.querySelector(".app-bottom-left-dock");
  const right = document.querySelector(".app-bottom-right-dock");
  const hLeft = left ? Math.ceil(left.getBoundingClientRect().height) : 0;
  const hRight = right ? Math.ceil(right.getBoundingClientRect().height) : 0;
  const h = Math.max(hLeft, hRight, 38);
  root.style.setProperty("--app-dock-h", `${h}px`);
  window.dispatchEvent(new Event("app-dock-reserve-sync"));
}

/** ResizeObserver keeps --app-dock-h in sync when dock pills wrap (narrow viewports). */
function AppDockReserveSync() {
  useEffect(() => {
    const left = document.querySelector(".app-bottom-left-dock");
    const right = document.querySelector(".app-bottom-right-dock");
    const ro = new ResizeObserver(() => syncAppBottomDockCssVars());
    if (left) ro.observe(left);
    if (right) ro.observe(right);
    syncAppBottomDockCssVars();
    window.addEventListener("resize", syncAppBottomDockCssVars);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncAppBottomDockCssVars);
    };
  }, []);
  return null;
}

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
      data-tour="launchpad-palette"
      onClick={() => setPalette(true)}
      title="Launchpad — search anywhere (⌘K or /)"
      aria-label="Open Launchpad"
    >
      <span className="launcher-fab-icon" aria-hidden="true">⌘</span>
      <span className="launcher-fab-label">Launch</span>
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
      data-tour="ask-claude"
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
      data-tour="alerts-inbox"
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

Object.assign(window, { GoFab, AskFab, AlertsFab, AppDockReserveSync });
