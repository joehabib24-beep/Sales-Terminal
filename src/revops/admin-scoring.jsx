/* =========================================================================
   ADMIN · SCORING ENGINE — dedicated tab: grade anything measurable
   ========================================================================= */

const { useState, useMemo, useCallback } = React;

const ENGINE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "grades", label: "Grade bands" },
  { id: "problems", label: "Problem zones" },
  { id: "deal-risk", label: "Deal risk" },
  { id: "deal-ai", label: "AI deal score" },
  { id: "coaching", label: "Coaching" },
  { id: "renewals", label: "Renewals & campaigns" },
  { id: "custom", label: "Custom metrics" },
  { id: "scorecards", label: "Scorecards" },
  { id: "catalog", label: "Metric catalog" },
  { id: "packs", label: "Packs" },
  { id: "alerts", label: "Alert rules" },
  { id: "impact", label: "Impact sim" },
  { id: "audit", label: "Audit log" },
];

function useScoringEditor() {
  const [cfg, setCfg] = useState(() => window.loadScoringConfig());
  const [saved, setSaved] = useState(false);

  const patch = useCallback((path, val) => {
    setCfg(prev => {
      const next = window.deepMerge(prev, {});
      const parts = path.split(".");
      let cur = next;
      for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
      cur[parts[parts.length - 1]] = val;
      return next;
    });
    setSaved(false);
  }, []);

  const patchList = useCallback((key, updater) => {
    setCfg(prev => {
      const next = window.deepMerge(prev, {});
      next[key] = updater(prev[key]);
      return next;
    });
    setSaved(false);
  }, []);

  const apply = useCallback(() => {
    window.publishScoringConfig(cfg);
    setSaved(true);
    setTimeout(() => setSaved(false), 2400);
  }, [cfg]);

  const reset = useCallback(() => {
    if (!confirm("Reset entire scoring engine to platform defaults?")) return;
    const def = window.deepMerge(window.DEFAULT_SCORING_CONFIG, {});
    setCfg(def);
    window.publishScoringConfig(def);
  }, []);

  const preview = useMemo(() => window.scoringPreview(cfg), [cfg]);

  return { cfg, setCfg, patch, patchList, apply, reset, saved, preview };
}

function ScoringField({ label, hint, value, onChange, min, max, step, unit }) {
  return (
    <label className="score-field">
      <span className="score-field-lbl">
        <b>{label}</b>
        {hint && <span className="dim">{hint}</span>}
      </span>
      <span className="score-field-ctrl">
        <input type="range" min={min} max={max} step={step || 1} value={value}
          onChange={e => onChange(+e.target.value)} />
        <input type="number" min={min} max={max} step={step || 1} value={value}
          onChange={e => onChange(+e.target.value)} />
        {unit && <span className="dim">{unit}</span>}
      </span>
    </label>
  );
}

function EngineToolbar({ saved, onApply, onReset, preview, weightWarn }) {
  return (
  <>
    <div className="scoring-toolbar">
      <span className="tag n">SCORING ENGINE · local rules drive grades, problem zones, and composites</span>
      <span style={{ flex: 1 }} />
      <span className="btn" onClick={onReset}>↺ RESET ALL</span>
      <span className={"btn primary" + (saved ? " on" : "")} onClick={onApply}>{saved ? "✓ APPLIED" : "APPLY ENGINE"}</span>
    </div>
    {preview && (
      <div className="scoring-preview">
        <span>Live on current book:</span>
        <b>{preview.problemZones.stalled}</b> stalled
        <b>{preview.problemZones.coldReps}</b> cold reps
        <b>{preview.problemZones.churnRisk}</b> churn-risk
        <b>{preview.problemZones.lowROICampaigns}</b> low-ROI campaigns
        <span className="dim">· {(window.getScoringConfig().customMetrics || []).filter(m => m.enabled !== false).length} custom metrics active</span>
        {weightWarn && <span className="amber"> · AI weights sum {weightWarn.toFixed(2)} (auto-normalized)</span>}
      </div>
    )}
  </>
  );
}

function OverviewPanel({ cfg, preview }) {
  const catalogCount = (window.MEASURABLE_CATALOG || []).reduce((s, c) => s + c.fields.length, 0);
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">
        Every measurable field in the platform can be normalized, weighted, graded, and surfaced as a problem.
        Built-in models cover deals, reps, renewals, and campaigns; <b>custom metrics</b> let RevOps define new composites without code.
      </p>
      <div className="scoring-stat-grid">
        <div className="scoring-stat"><div className="k">Measurable fields</div><div className="v">{catalogCount}</div></div>
        <div className="scoring-stat"><div className="k">Built-in models</div><div className="v">6</div></div>
        <div className="scoring-stat"><div className="k">Custom metrics</div><div className="v">{(cfg.customMetrics || []).length}</div></div>
        <div className="scoring-stat"><div className="k">Scorecards</div><div className="v">{(cfg.scorecards || []).length}</div></div>
        <div className="scoring-stat"><div className="k">Grade bands</div><div className="v">{(cfg.gradeBands || []).length}</div></div>
        <div className="scoring-stat"><div className="k">Open deals at risk</div><div className="v dn">{preview ? preview.dealsAtRisk : "—"}</div></div>
      </div>
      <div className="scoring-callout">
        <b>How grading works</b>
        <ol>
          <li>Pick fields from the <b>Metric catalog</b> (or use a built-in model tab).</li>
          <li>Normalize each input (ratio, inverse, percent, or raw 0–100).</li>
          <li>Weight components into a composite 0–100 score.</li>
          <li>Map to <b>grade bands</b> (A/B/C/F) used across coaching, popouts, and scorecards.</li>
        </ol>
      </div>
    </div>
  );
}

function GradeBandsPanel({ cfg, patch, patchList }) {
  return (
    <div className="scoring-panel">
      <p className="scoring-desc">Global letter grades applied to any 0–100 composite (coaching cells, custom metrics, scorecards).</p>
      <table className="field-table score-grade-table">
        <thead>
          <tr><th>Grade</th><th>Min score</th><th>Tone</th><th></th></tr>
        </thead>
        <tbody>
          {(cfg.gradeBands || []).map((b, i) => (
            <tr key={b.id}>
              <td><input className="score-inline-inp" value={b.label}
                onChange={e => patchList("gradeBands", rows => rows.map((r, j) => j === i ? { ...r, label: e.target.value } : r))} /></td>
              <td><input type="number" className="score-inline-inp" min={0} max={100} value={b.min}
                onChange={e => patchList("gradeBands", rows => rows.map((r, j) => j === i ? { ...r, min: +e.target.value } : r))} /></td>
              <td>
                <select value={b.tone} onChange={e => patchList("gradeBands", rows => rows.map((r, j) => j === i ? { ...r, tone: e.target.value } : r))}>
                  <option value="up">Green</option>
                  <option value="fl">Yellow</option>
                  <option value="dn">Red</option>
                </select>
              </td>
              <td><span className="btn" onClick={() => patchList("gradeBands", rows => rows.filter((_, j) => j !== i))}>✕</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="btn" onClick={() => patchList("gradeBands", rows => [...rows, { id: "g" + Date.now(), label: "New band", min: 40, tone: "fl" }])}>+ ADD BAND</span>
      <div className="scoring-sync-note">
        Coaching good/watch thresholds sync from bands A/B: good ≥ {cfg.coaching.goodMin} · watch ≥ {cfg.coaching.watchMin}
        <span className="btn" style={{ marginLeft: 8 }} onClick={() => {
          const bands = (cfg.gradeBands || []).slice().sort((a, b) => b.min - a.min);
          if (bands[0]) patch("coaching.goodMin", bands[0].min);
          if (bands[1]) patch("coaching.watchMin", bands[1].min);
        }}>SYNC FROM BANDS</span>
      </div>
    </div>
  );
}

function ProblemsPanel({ cfg, patch }) {
  return (
    <div className="scoring-sections scoring-sections-single">
      <section className="scoring-section">
        <h3>Problem zone thresholds</h3>
        <ScoringField label="Stalled deal — min risk" value={cfg.dealRisk.problemMin} min={40} max={95}
          onChange={v => { patch("dealRisk.problemMin", v); patch("problemZones.stalledRiskMin", v); }} />
        <ScoringField label="Cold rep — max attainment %" value={cfg.problemZones.coldRepAttainmentMax} min={20} max={90} unit="%"
          onChange={v => patch("problemZones.coldRepAttainmentMax", v)} />
        <ScoringField label="Churn-risk renewal — min signal" value={cfg.problemZones.churnRiskMin} min={30} max={95}
          onChange={v => { patch("problemZones.churnRiskMin", v); patch("renewal.riskMin", v); }} />
        <ScoringField label="Low-ROI campaign — max pipe ratio" value={cfg.problemZones.lowCampaignPipeRatioMax} min={1} max={8} step={0.5} unit="×"
          onChange={v => patch("problemZones.lowCampaignPipeRatioMax", v)} />
        <label className="score-check">
          <input type="checkbox" checked={cfg.problemZones.slippedUsesFlag !== false}
            onChange={e => patch("problemZones.slippedUsesFlag", e.target.checked)} />
          Include slipped deals (slippedQ on open opps)
        </label>
      </section>
    </div>
  );
}

function DealRiskPanel({ cfg, patch }) {
  return (
    <div className="scoring-panel">
      <code className="scoring-formula">
        risk = min(99, stageAge × {cfg.dealRisk.stageAgeMultiplier} + riskFactors × {cfg.dealRisk.pointsPerRiskFactor}
        {cfg.dealRisk.lateStageProposalBonus > 0 ? ` + ${cfg.dealRisk.lateStageProposalBonus} if Proposal & close < ${cfg.dealRisk.lateStageCloseDays}d` : ""})
      </code>
      <div className="scoring-sections">
        <section className="scoring-section">
          <ScoringField label="Stage age multiplier" value={cfg.dealRisk.stageAgeMultiplier} min={0.5} max={3} step={0.1} onChange={v => patch("dealRisk.stageAgeMultiplier", v)} />
          <ScoringField label="Points per risk factor" value={cfg.dealRisk.pointsPerRiskFactor} min={5} max={40} onChange={v => patch("dealRisk.pointsPerRiskFactor", v)} />
          <ScoringField label="Watch tier (yellow)" value={cfg.dealRisk.watchMin} min={20} max={80} onChange={v => patch("dealRisk.watchMin", v)} />
          <ScoringField label="Problem tier (red)" value={cfg.dealRisk.problemMin} min={50} max={99} onChange={v => patch("dealRisk.problemMin", v)} />
          <ScoringField label="Alert critical" value={cfg.dealRisk.alertCritMin} min={70} max={99} onChange={v => patch("dealRisk.alertCritMin", v)} />
          <ScoringField label="War room escalate" value={cfg.dealRisk.escalateMin} min={60} max={99}
            onChange={v => { patch("dealRisk.escalateMin", v); patch("warRoom.escalateRiskMin", v); }} />
        </section>
      </div>
    </div>
  );
}


function DealAIPanel({ cfg, patch, patchList }) {
  const patchFactor = (id, key, val) => {
    patchList("dealAI", block => ({
      ...block,
      factors: (block.factors || []).map(f => f.id === id ? { ...f, [key]: val } : f),
    }));
  };
  const weightSum = (cfg.dealAI.factors || []).filter(f => f.enabled !== false).reduce((s, f) => s + f.weight, 0);
  return (
    <div className="scoring-panel">
      <ScoringField label="LIKELY tier min" value={cfg.dealAI.tierLikelyMin} min={60} max={95} onChange={v => patch("dealAI.tierLikelyMin", v)} />
      <ScoringField label="WATCH tier min" value={cfg.dealAI.tierWatchMin} min={35} max={80} onChange={v => patch("dealAI.tierWatchMin", v)} />
      <div className="score-factor-table">
        <div className="score-factor-head"><span>Factor</span><span>Weight</span><span>On</span></div>
        {(cfg.dealAI.factors || []).map(f => (
          <div key={f.id} className="score-factor-row">
            <span>{f.label}</span>
            <input type="number" min={0} max={1} step={0.01} value={f.weight} onChange={e => patchFactor(f.id, "weight", +e.target.value)} />
            <input type="checkbox" checked={f.enabled !== false} onChange={e => patchFactor(f.id, "enabled", e.target.checked)} />
          </div>
        ))}
      </div>
      <p className="dim" style={{ fontSize: 10 }}>Weight sum: {weightSum.toFixed(2)}</p>
    </div>
  );
}

function CoachingPanel({ cfg, patch }) {
  return (
    <div className="scoring-panel">
      <ScoringField label="Good min" value={cfg.coaching.goodMin} min={50} max={90} onChange={v => patch("coaching.goodMin", v)} />
      <ScoringField label="Watch min" value={cfg.coaching.watchMin} min={30} max={75} onChange={v => patch("coaching.watchMin", v)} />
      <ScoringField label="Multi-thread mult" value={cfg.coaching.multithreadMultiplier} min={8} max={30} onChange={v => patch("coaching.multithreadMultiplier", v)} />
      <ScoringField label="Slip penalty" value={cfg.coaching.slippedPenalty} min={2} max={20} onChange={v => patch("coaching.slippedPenalty", v)} />
    </div>
  );
}

function RenewalsPanel({ cfg, patch }) {
  return (
    <div className="scoring-panel">
      <ScoringField label="Churn at-risk min" value={cfg.renewal.riskMin} min={40} max={90} onChange={v => { patch("renewal.riskMin", v); patch("problemZones.churnRiskMin", v); }} />
      <ScoringField label="Watch min" value={cfg.renewal.watchMin} min={10} max={60} onChange={v => patch("renewal.watchMin", v)} />
      <ScoringField label="Low ROI pipe max" value={cfg.problemZones.lowCampaignPipeRatioMax} min={1} max={8} step={0.5} onChange={v => patch("problemZones.lowCampaignPipeRatioMax", v)} />
    </div>
  );
}

function CustomMetricsPanel({ cfg, patchList }) {
  const [editId, setEditId] = useState(null);
  const metrics = cfg.customMetrics || [];
  const editing = metrics.find(m => m.id === editId);
  return (
    <div className="scoring-panel">
      <div className="scoring-metric-list">
        {metrics.map(m => (
          <div key={m.id} className={"scoring-metric-card" + (editId === m.id ? " on" : "")} onClick={() => setEditId(m.id)}>
            <b>{m.name}</b><span className="dim"> {m.entity}</span>
          </div>
        ))}
        <span className="btn" onClick={() => {
          const id = "cm-" + Date.now();
          patchList("customMetrics", rows => [...rows, { id, name: "New metric", entity: "deal", enabled: true, components: [{ fieldId: "riskScore", weight: 1, mode: "inverse", cap: 100 }] }]);
          setEditId(id);
        }}>+ METRIC</span>
      </div>
      {editing && <MetricPreview metric={editing} />}
    </div>
  );
}

function MetricPreview({ metric }) {
  const samples = useMemo(() => {
    if (!metric || !window.evaluateCustomMetric) return [];
    return window.getRecordsForEntity(metric.entity).slice(0, 5).map(r => ({
      label: r.account || r.name || r.id,
      ev: window.evaluateCustomMetric(metric, r),
    }));
  }, [metric]);
  if (!samples.length) return null;
  return (
    <div className="scoring-metric-preview">
      {samples.map(s => (
        <div key={s.label} className="scoring-preview-row">
          <span>{s.label}</span>
          <span className="mono-num">{s.ev ? s.ev.composite : "—"}</span>
          <span className="dim">{s.ev ? s.ev.grade.label : ""}</span>
        </div>
      ))}
    </div>
  );
}

function ScorecardsPanel({ cfg, patchList }) {
  const cards = cfg.scorecards || [];
  const [sel, setSel] = useState(cards[0]?.id || null);
  const card = cards.find(c => c.id === sel);
  const results = useMemo(() => card && window.evaluateScorecard ? window.evaluateScorecard(card, cfg) : [], [card, cfg]);
  return (
    <div className="scoring-panel">
      {cards.map(c => <span key={c.id} className={"chip" + (sel === c.id ? " on" : "")} onClick={() => setSel(c.id)}>{c.name}</span>)}
      {card && (
        <table className="field-table" style={{ marginTop: 10 }}>
          <tbody>
            {results.map(r => (
              <tr key={r.id}><td>{r.label}</td><td className="mono-num">{r.composite}</td><td>{r.grade?.label}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function CatalogPanel() {
  return (
    <div className="scoring-panel">
      {(window.MEASURABLE_CATALOG || []).map(cat => (
        <div key={cat.entity}>
          <div className="scoring-catalog-h">{cat.label}</div>
          <table className="field-table"><tbody>
            {cat.fields.map(f => (
              <tr key={f.id}><td>{f.label}</td><td>{f.type}</td><td>{(f.modes||[]).join(", ")}</td></tr>
            ))}
          </tbody></table>
        </div>
      ))}
    </div>
  );
}

function AdminScoringEngine() {
  const [tab, setTab] = useState("overview");
  const { cfg, patch, patchList, apply, reset, saved, preview } = useScoringEditor();
  const weightWarn = preview && Math.abs(preview.weightSum - 1) > 0.02 ? preview.weightSum : null;
  return (
    <div className="zone scoring-zone scoring-engine">
      <div className="zone-h"><span>SCORING ENGINE</span><span className="dim">anything measurable can be scored</span></div>
      <EngineToolbar saved={saved} onApply={apply} onReset={reset} preview={preview} weightWarn={weightWarn} />
      <div className="scoring-engine-layout">
        <nav className="scoring-engine-nav">
          {ENGINE_TABS.map(t => (
            <button key={t.id} type="button" className={"scoring-engine-nav-item" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </nav>
        <div className="scoring-engine-body">
          {tab === "overview" && <OverviewPanel cfg={cfg} preview={preview} />}
          {tab === "grades" && <GradeBandsPanel cfg={cfg} patch={patch} patchList={patchList} />}
          {tab === "problems" && <ProblemsPanel cfg={cfg} patch={patch} />}
          {tab === "deal-risk" && <DealRiskPanel cfg={cfg} patch={patch} />}
          {tab === "deal-ai" && <DealAIPanel cfg={cfg} patch={patch} patchList={patchList} />}
          {tab === "coaching" && <CoachingPanel cfg={cfg} patch={patch} />}
          {tab === "renewals" && <RenewalsPanel cfg={cfg} patch={patch} />}
          {tab === "custom" && <CustomMetricsPanel cfg={cfg} patchList={patchList} />}
          {tab === "scorecards" && <ScorecardsPanel cfg={cfg} patchList={patchList} />}
          {tab === "catalog" && <CatalogPanel />}
          {tab === "packs" && window.PacksPanel && <window.PacksPanel cfg={cfg} />}
          {tab === "alerts" && window.AlertRulesPanel && <window.AlertRulesPanel />}
          {tab === "impact" && window.ImpactPanel && <window.ImpactPanel cfg={cfg} />}
          {tab === "audit" && window.AuditPanel && <window.AuditPanel />}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { AdminScoringEngine, ScoringSettingsSetup: AdminScoringEngine });
