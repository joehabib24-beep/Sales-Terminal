

function useDrillFocusTrap(panelRef, drillId, auto) {
  useEffect(() => {
    if (!drillId || auto) return undefined;
    const prev = document.activeElement;
    const t = requestAnimationFrame(() => {
      const closeBtn = panelRef.current && panelRef.current.querySelector(".launch-drilldown-close");
      if (closeBtn) closeBtn.focus();
    });
    return () => {
      cancelAnimationFrame(t);
      if (prev && prev.focus) prev.focus();
    };
  }, [drillId, auto, panelRef]);

  useEffect(() => {
    if (!drillId) return undefined;
    const trap = (e) => {
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", trap);
    return () => window.removeEventListener("keydown", trap);
  }, [drillId, panelRef]);
}

function useDrillMetricOrigin(hostRef, activeMetricId, drillId) {
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !drillId) {
      if (host) {
        host.style.removeProperty("--drill-ox");
        host.style.removeProperty("--drill-oy");
      }
      return undefined;
    }
    const metric = host.querySelector(
      '.launch-drill-metric.is-drill-active[data-metric-id="' + activeMetricId + '"]'
    ) || host.querySelector(".launch-drill-metric.is-drill-active");
    if (!metric) return undefined;
    const hostRect = host.getBoundingClientRect();
    const mRect = metric.getBoundingClientRect();
    const ox = ((mRect.left + mRect.width / 2 - hostRect.left) / hostRect.width) * 100;
    const oy = ((mRect.top + mRect.height / 2 - hostRect.top) / hostRect.height) * 100;
    host.style.setProperty("--drill-ox", ox.toFixed(2) + "%");
    host.style.setProperty("--drill-oy", oy.toFixed(2) + "%");
    return undefined;
  }, [hostRef, activeMetricId, drillId]);
}

function LaunchDrillIsoViz({ rows }) {
  const nums = rows.map((r) => parseFloat(String(r[1]).replace(/[^0-9.]/g, "")) || 0);
  const max = Math.max(...nums, 1);
  return (
    <div className="launch-drill-iso" aria-hidden="true">
      <svg className="launch-drill-iso-svg" viewBox="0 0 200 72" preserveAspectRatio="xMidYMid meet">
        {rows.slice(0, 4).map((row, i) => {
          const h = Math.max(8, (nums[i] / max) * 52);
          const x = 18 + i * 46;
          return (
            <g key={i} className="launch-drill-iso-bar" style={{ "--bar-i": i }}>
              <rect x={x} y={64 - h} width={28} height={h} rx="3" className="launch-drill-iso-face" />
              <polygon
                points={x + "," + (64 - h) + " " + (x + 28) + "," + (64 - h) + " " + (x + 34) + "," + (58 - h) + " " + (x + 6) + "," + (58 - h)}
                className="launch-drill-iso-top"
              />
              <polygon
                points={x + 28 + "," + (64 - h) + " " + (x + 34) + "," + (58 - h) + " " + (x + 34) + ",58 " + (x + 28) + ",64"}
                className="launch-drill-iso-side"
              />
            </g>
          );
        })}
      </svg>
      <motion.div className="launch-drill-iso-labels">
