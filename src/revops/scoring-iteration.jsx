/* =========================================================================
   SCORING ITERATION — admin panels: packs, alert rules, impact, audit
   ========================================================================= */

function PacksPanel({ cfg }) {
  const download = () => {
    const json = window.exportScoringPack(cfg, { name: "Orbit pack" });
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rcr-scoring-pack-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
  };
  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        window.importScoringPack(reader.result);
        window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "Scoring pack imported and applied" } }));
      } catch (err) {
        alert("Import failed: " + err.message);
      }
    };
    reader.readAsText(f);
  };
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">Share golden rules across sandboxes, regions, or fiscal years. Includes scoring config + alert rule toggles.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <span className="btn primary" onClick={download}>↓ EXPORT PACK (JSON)</span>
        <label className="btn">
          ↑ IMPORT PACK
          <input type="file" accept=".json,application/json" style={{ display: "none" }} onChange={onFile} />
        </label>
      </div>
      <pre className="scoring-pack-preview">{window.exportScoringPack(cfg).slice(0, 800)}…</pre>
    </div>
  );
}

function AlertRulesPanel() {
  const [rules, setRules] = useState(() => window.loadAlertRules());
  const save = () => {
    window.saveAlertRules(rules);
    window.rebuildAlertsFromScoring();
    window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "Alert rules saved · inbox refreshed" } }));
  };
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">Alerts inbox is rebuilt from these rules + your scoring thresholds when you apply.</p>
      <table className="field-table">
        <thead><tr><th>On</th><th>Rule</th><th>Type</th><th>Sev</th></tr></thead>
        <tbody>
          {rules.map((r, i) => (
            <tr key={r.id}>
              <td><input type="checkbox" checked={r.enabled !== false} onChange={e => {
                const next = rules.slice();
                next[i] = { ...r, enabled: e.target.checked };
                setRules(next);
              }} /></td>
              <td>{r.label}</td>
              <td className="muted">{r.type}</td>
              <td><span className={"tag " + (r.sev === "CRIT" ? "c" : r.sev === "WARN" ? "w" : "b")}>{r.sev}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="btn primary" onClick={save}>SAVE & REFRESH ALERTS</span>
    </div>
  );
}

function ImpactPanel({ cfg }) {
  const impact = useMemo(() => window.simulateConfigImpact ? window.simulateConfigImpact(cfg) : null, [cfg]);
  if (!impact) return <div className="dim">Load data to simulate impact.</div>;
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">Preview how your <b>draft</b> thresholds change problem counts before you hit Apply.</p>
      <div className="scoring-impact-grid">
        <div className="scoring-impact-card">
          <div className="k">Stalled deals</div>
          <div className="v">{impact.before.stalled} → <b className={impact.deltaStalled > 0 ? "dn" : "up"}>{impact.after.stalled}</b></div>
        </div>
        <div className="scoring-impact-card">
          <div className="k">Cold reps</div>
          <div className="v">{impact.before.coldReps} → <b>{impact.after.coldReps}</b></div>
        </div>
        <div className="scoring-impact-card">
          <div className="k">Churn risk</div>
          <div className="v">{impact.before.churnRisk} → <b>{impact.after.churnRisk}</b></div>
        </div>
        <div className="scoring-impact-card">
          <div className="k">Deals at risk (risk min)</div>
          <div className="v">{impact.dealsBefore} → <b>{impact.dealsAfter}</b></div>
        </div>
      </div>
    </div>
  );
}

function AuditPanel() {
  const [log, setLog] = useState(() => window.getScoreAuditLog());
  useEffect(() => {
    const h = () => setLog(window.getScoreAuditLog());
    window.addEventListener("rcr-score-audit", h);
    return () => window.removeEventListener("rcr-score-audit", h);
  }, []);
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">Every scoring apply records which deals shifted AI/risk scores — audit trail for RevOps governance.</p>
      {log.length === 0 && <div className="dim">No audit entries yet. Apply scoring rules to create the first snapshot.</div>}
      {log.map(entry => (
        <div key={entry.id} className="scoring-audit-entry">
          <div className="scoring-audit-meta">
            <span className="amber">{entry.type}</span>
            <span className="dim">{new Date(entry.ts).toLocaleString()}</span>
          </div>
          <div>{entry.summary}</div>
          {entry.problemZoneDelta && (
            <div className="dim" style={{ fontSize: 10 }}>
              Δ stalled {entry.problemZoneDelta.stalled >= 0 ? "+" : ""}{entry.problemZoneDelta.stalled}
              {" · "}Δ cold {entry.problemZoneDelta.coldReps >= 0 ? "+" : ""}{entry.problemZoneDelta.coldReps}
            </div>
          )}
          {entry.diffs && entry.diffs.length > 0 && (
            <table className="field-table" style={{ marginTop: 6 }}>
              <tbody>
                {entry.diffs.slice(0, 8).map(d => (
                  <tr key={d.id}>
                    <td>{d.label}</td>
                    <td className="mono-num">{d.changes.map(c => c.field + " " + c.from + "→" + c.to).join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  );
}

Object.assign(window, { PacksPanel, AlertRulesPanel, ImpactPanel, AuditPanel });
