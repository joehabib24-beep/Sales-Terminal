/* =========================================================================
   TERRITORY & CAPACITY — drag accounts between reps, hiring & utilization signals
   ========================================================================= */

const { useState: useStateTP, useMemo: useMemoTP } = React;

function buildTerritoryBaseline(RD) {
  const map = {};
  RD.REPS.forEach((r) => { map[r.id] = []; });
  RD.ACCOUNTS.forEach((a) => {
    const deals = RD.dealsForAccount(a.id);
    const owner = deals.length ? deals[0].ownerId : RD.REPS[0].id;
    if (map[owner]) map[owner].push(a.id);
    else map[RD.REPS[0].id].push(a.id);
  });
  return map;
}

function computeTerritoryRepStats(RD, assignments, baseline) {
  const out = {};
  RD.REPS.forEach((rep) => {
    const acctIds = assignments[rep.id] || [];
    const accts = acctIds.map((id) => RD.findAccount(id)).filter(Boolean);
    const arr = accts.reduce((s, a) => s + a.arr, 0);
    const baselineAccts = (baseline[rep.id] || []).map((id) => RD.findAccount(id)).filter(Boolean);
    const baselineArr = baselineAccts.reduce((s, a) => s + a.arr, 0);
    const arrShift = baselineArr > 0 ? arr / baselineArr : 1;
    const projAttainment = rep.attainmentQ * Math.min(1.6, Math.max(0.3, Math.pow(arrShift, 0.65)));
    const load = accts.reduce((s, a) => s + (a.segment === "ENT" ? 12 : a.segment === "MM" ? 6 : 2), 0);
    const capacityPct = (load / 100) * 100;
    const ent = accts.filter((a) => a.segment === "ENT").length;
    const mm = accts.filter((a) => a.segment === "MM").length;
    const smb = accts.filter((a) => a.segment === "SMB").length;
    out[rep.id] = {
      accts, arr, baselineArr, arrShift, projAttainment, load, capacityPct, count: accts.length,
      ent, mm, smb,
    };
  });
  return out;
}

function computeTerritoryOrgRollup(stats, assignments, baseline, RD) {
  const totalQuota = RD.REPS.reduce((s, r) => s + r.quotaQ, 0);
  const totalProjAttainment = RD.REPS.reduce(
    (s, r) => s + (stats[r.id]?.projAttainment || r.attainmentQ) * r.quotaQ,
    0
  );
  const projPct = totalProjAttainment / totalQuota;
  const baselineAttainment = RD.REPS.reduce((s, r) => s + r.attainmentQ * r.quotaQ, 0) / totalQuota;
  const overloaded = RD.REPS.filter((r) => (stats[r.id]?.capacityPct || 0) > 110).length;
  const undercap = RD.REPS.filter((r) => (stats[r.id]?.capacityPct || 0) < 60).length;
  const totalAccts = Object.values(assignments).reduce((s, a) => s + a.length, 0);
  const dirty = JSON.stringify(assignments) !== JSON.stringify(baseline);
  const utilSum = RD.REPS.reduce((s, r) => s + (stats[r.id]?.capacityPct || 0), 0);
  const avgUtil = RD.REPS.length ? utilSum / RD.REPS.length : 0;
  const hotPods = {};
  RD.REPS.forEach((r) => {
    const cap = stats[r.id]?.capacityPct || 0;
    if (cap > 110) hotPods[r.pod] = (hotPods[r.pod] || 0) + 1;
  });
  return {
    totalQuota, projPct, baselineAttainment, overloaded, undercap, totalAccts, dirty, avgUtil, hotPods,
  };
}

/** Live hiring, rebalance, and utilization recommendations */
function buildTerritoryRecommendations(RD, stats, orgStats, opts) {
  const period = opts?.period;
  const future = period?.isFuture;
  const recs = [];
  const reps = RD.REPS;
  const overloaded = reps.filter((r) => (stats[r.id]?.capacityPct || 0) > 110);
  const undercap = reps.filter((r) => r.ramped && (stats[r.id]?.capacityPct || 0) < 60);
  const avgUtil = orgStats.avgUtil || 0;

  if (overloaded.length >= 2 && avgUtil >= 88) {
    const segCounts = { ENT: 0, MM: 0, SMB: 0 };
    overloaded.forEach((r) => {
      const s = stats[r.id];
      if (s?.ent) segCounts.ENT += s.ent;
      if (s?.mm) segCounts.MM += s.mm;
      if (s?.smb) segCounts.SMB += s.smb;
    });
    const topSeg = Object.entries(segCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "MM";
    const hires = Math.min(3, Math.ceil(overloaded.length / 2));
    recs.push({
      id: "hire",
      severity: "dn",
      title: future ? `Plan ${hires} ${topSeg} hire${hires > 1 ? "s" : ""} · ${period?.span || "next period"}` : `Hire ${hires} ${topSeg} rep${hires > 1 ? "s" : ""}`,
      detail: `${overloaded.length} territories >110% · org avg ${Math.round(avgUtil)}% utilization`,
      score: 90 + overloaded.length,
    });
  }

  overloaded.forEach((ov) => {
    const podUnder = undercap.filter((u) => u.pod === ov.pod && u.id !== ov.id);
    if (!podUnder.length) return;
    const target = podUnder.sort(
      (a, b) => (stats[a.id]?.capacityPct || 0) - (stats[b.id]?.capacityPct || 0)
    )[0];
    const fromPct = Math.round(stats[ov.id]?.capacityPct || 0);
    const toPct = Math.round(stats[target.id]?.capacityPct || 0);
    recs.push({
      id: `rebal-${ov.id}-${target.id}`,
      severity: "fl",
      title: `Rebalance ${ov.name.split(" ")[0]} → ${target.name.split(" ")[0]}`,
      detail: `Same pod · ${fromPct}% → ${toPct}% capacity after moving ENT/MM accounts`,
      score: 70 + fromPct - toPct,
      repId: ov.id,
    });
  });

  if (undercap.length >= 3 && overloaded.length === 0 && avgUtil < 72) {
    recs.push({
      id: "consolidate",
      severity: "fl",
      title: "Consolidate under-utilized books",
      detail: `${undercap.length} reps below 60% capacity — merge SMB/MM territories before adding headcount`,
      score: 55 + undercap.length,
    });
  }

  const coldHighCap = reps.filter(
    (r) => r.ramped && r.attainmentQ < 0.55 && (stats[r.id]?.capacityPct || 0) > 95
  );
  coldHighCap.slice(0, 2).forEach((r) => {
    recs.push({
      id: `coach-${r.id}`,
      severity: "fl",
      title: `${r.name.split(" ")[0]}: high load, low attainment`,
      detail: `${Math.round(stats[r.id]?.capacityPct || 0)}% capacity · ${Math.round(r.attainmentQ * 100)}% att. — coaching before expansion`,
      score: 62,
      repId: r.id,
    });
  });

  Object.entries(orgStats.hotPods || {}).forEach(([pod, n]) => {
    if (n >= 2) {
      recs.push({
        id: `pod-${pod}`,
        severity: "dn",
        title: `${pod.replace(/^Pod [A-G] — /, "")}: ${n} overloaded`,
        detail: "Pod-level capacity breach — review account routing rules",
        score: 50 + n * 12,
      });
    }
  });

  if (!recs.length && orgStats.overloaded === 0) {
    recs.push({
      id: "healthy",
      severity: "up",
      title: "Territory balance looks healthy",
      detail: `Org avg ${Math.round(avgUtil)}% utilization · drag accounts to model changes`,
      score: 10,
    });
  }

  return recs
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

function hubTerritoryCapacitySnapshot(RD, period) {
  if (!RD) return null;
  const baseline = buildTerritoryBaseline(RD);
  const stats = computeTerritoryRepStats(RD, baseline, baseline);
  const org = computeTerritoryOrgRollup(stats, baseline, baseline, RD);
  const meta = period || {};
  let avgUtil = org.avgUtil;
  if (meta.isFuture) avgUtil *= 1.06;
  else if (meta.isPast) avgUtil *= 0.94;
  const recs = buildTerritoryRecommendations(RD, stats, { ...org, avgUtil }, { period: meta });
  const top = recs[0];
  return {
    overloaded: org.overloaded,
    undercap: org.undercap,
    avgUtil: Math.round(avgUtil),
    projAttPct: Math.round(org.projPct * 100),
    recCount: recs.length,
    topRecTitle: top?.title || "Balanced",
    topRecSeverity: top?.severity || "up",
    hireSignal: recs.some((r) => r.id === "hire"),
  };
}

function TerritoryRecommendations({ recs, onFocusRep }) {
  if (!recs?.length) return null;
  return (
    <div className="tp-recs zone" style={{ marginTop: 0 }}>
      <div className="zone-h">
        <span>LIVE RECOMMENDATIONS · HIRING & UTILIZATION</span>
        <span className="dim">{recs.length} signal{recs.length !== 1 ? "s" : ""}</span>
      </div>
      <ul className="tp-recs-list">
        {recs.map((r) => (
          <li key={r.id} className={"tp-rec " + (r.severity || "fl")}>
            <div className="tp-rec-main">
              <span className={"tp-rec-dot " + (r.severity || "fl")} aria-hidden="true" />
              <div className="tp-rec-text">
                <b>{r.title}</b>
                <span className="dim">{r.detail}</span>
              </div>
            </div>
            {r.repId && onFocusRep && (
              <button type="button" className="tp-rec-go" onClick={() => onFocusRep(r.repId)}>
                Focus rep ↗
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TerritoryPlannerPage() {
  const { openPopout, setAIContext, setAI } = useApp();

  const baseline = useMemoTP(() => buildTerritoryBaseline(window.RD), []);

  const [assignments, setAssignments] = useStateTP(baseline);
  const [dragging, setDragging] = useStateTP(null);
  const [dragOver, setDragOver] = useStateTP(null);
  const [filter, setFilter] = useStateTP("ALL");
  const [focusRepId, setFocusRepId] = useStateTP(null);

  const pods = ["ALL", ...new Set(window.RD.REPS.map((r) => r.pod))];
  const visibleReps = filter === "ALL"
    ? window.RD.REPS
    : window.RD.REPS.filter((r) => r.pod === filter);

  const stats = useMemoTP(
    () => computeTerritoryRepStats(window.RD, assignments, baseline),
    [assignments, baseline]
  );

  const orgStats = useMemoTP(
    () => computeTerritoryOrgRollup(stats, assignments, baseline, window.RD),
    [stats, assignments, baseline]
  );

  const recommendations = useMemoTP(
    () => buildTerritoryRecommendations(window.RD, stats, orgStats, {}),
    [stats, orgStats]
  );

  const startDrag = (acctId, fromRepId) => (e) => {
    setDragging({ acctId, fromRepId });
    e.dataTransfer.effectAllowed = "move";
  };
  const onDragOver = (repId) => (e) => {
    e.preventDefault();
    if (dragOver !== repId) setDragOver(repId);
  };
  const onDrop = (toRepId) => (e) => {
    e.preventDefault();
    if (!dragging || dragging.fromRepId === toRepId) {
      setDragging(null);
      setDragOver(null);
      return;
    }
    setAssignments((prev) => {
      const next = { ...prev };
      next[dragging.fromRepId] = (next[dragging.fromRepId] || []).filter((id) => id !== dragging.acctId);
      next[toRepId] = [...(next[toRepId] || []), dragging.acctId];
      return next;
    });
    setDragging(null);
    setDragOver(null);
  };

  const reset = () => {
    setAssignments(baseline);
    setFocusRepId(null);
  };

  const onFocusRep = (repId) => {
    const rep = window.RD.REPS.find((r) => r.id === repId);
    if (rep) {
      setFilter(rep.pod);
      setFocusRepId(repId);
      requestAnimationFrame(() => {
        const el = document.querySelector(`[data-tp-rep="${repId}"]`);
        if (el) {
          try { el.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
        }
      });
    }
  };

  return (
    <>
      <div className="kpi-strip" style={{ gridTemplateColumns: "repeat(8, 1fr)" }}>
        <div className="kpi-cell"><div className="k">Reps</div><div className="v">{window.RD.REPS.length}</div></div>
        <div className="kpi-cell"><div className="k">Accounts in plan</div><div className="v">{orgStats.totalAccts}</div></div>
        <div className="kpi-cell">
          <div className="k">Avg utilization</div>
          <div className={"v " + (orgStats.avgUtil > 105 ? "dn" : orgStats.avgUtil < 70 ? "fl" : "up")}>{Math.round(orgStats.avgUtil)}%</div>
          <div className="d dim">target band 85–100%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Baseline Attainment</div>
          <div className={"v " + (orgStats.baselineAttainment >= 1 ? "up" : "fl")}>{Math.round(orgStats.baselineAttainment * 100)}%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Projected Attainment</div>
          <div className={"v " + (orgStats.projPct >= 1 ? "up" : orgStats.projPct >= 0.85 ? "fl" : "dn")}>{Math.round(orgStats.projPct * 100)}%</div>
          <div className={"d mono-num " + (orgStats.projPct > orgStats.baselineAttainment ? "up" : orgStats.projPct < orgStats.baselineAttainment ? "dn" : "dim")}>
            {orgStats.projPct > orgStats.baselineAttainment ? "▲ +" : orgStats.projPct < orgStats.baselineAttainment ? "▼ −" : "— "}
            {Math.abs(Math.round((orgStats.projPct - orgStats.baselineAttainment) * 100))}pt vs baseline
          </div>
        </div>
        <div className="kpi-cell" style={{ cursor: orgStats.overloaded > 0 ? "pointer" : "default" }}>
          <div className="k">Overloaded {orgStats.overloaded > 0 && <span className="problem-dot"></span>}</div>
          <div className={"v " + (orgStats.overloaded > 0 ? "dn" : "up")}>{orgStats.overloaded}</div>
          <div className="d dim">capacity {">"} 110%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Under-utilized</div>
          <div className={"v " + (orgStats.undercap > 4 ? "fl" : "up")}>{orgStats.undercap}</div>
          <div className="d dim">capacity {"<"} 60%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Live signals</div>
          <div className="v fl">{recommendations.filter((r) => r.id !== "healthy").length}</div>
          <div className="d dim">hiring · rebalance · coaching</div>
        </div>
      </div>

      <Tape label="CAPACITY PLANNING"/>

      <TerritoryRecommendations recs={recommendations} onFocusRep={onFocusRep} />

      <div className="chip-row">
        <span className="dim" style={{ fontSize: 10, letterSpacing: ".12em", fontWeight: 700, marginRight: 6 }}>POD FILTER</span>
        {pods.map((p) => (
          <Chip key={p} on={filter === p} onClick={() => setFilter(p)}>{p === "ALL" ? "ALL TEAMS" : p.replace("Pod ", "")}</Chip>
        ))}
        <span style={{ flex: 1 }}></span>
        {orgStats.dirty && (
          <>
            <span style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700, marginRight: 10 }}>● UNSAVED CHANGES</span>
            <span className="btn" onClick={reset}>↺ RESET TO BASELINE</span>
          </>
        )}
        <span className="btn primary" onClick={() => {
          setAIContext({
            _label: "Territory capacity plan",
            baselineAttainment: Math.round(orgStats.baselineAttainment * 100),
            projectedAttainment: Math.round(orgStats.projPct * 100),
            overloaded: orgStats.overloaded,
            undercap: orgStats.undercap,
            avgUtil: Math.round(orgStats.avgUtil),
            recommendations: recommendations.map((r) => r.title).join("; "),
          });
          setAI(true);
        }}>ASK CLAUDE TO REVIEW PLAN ↗</span>
      </div>

      <div className="zone" style={{ marginTop: 0 }}>
        <div className="zone-h">
          <span>REP TERRITORIES · DRAG ACCOUNTS BETWEEN CARDS</span>
          <span className="dim">{visibleReps.length} reps shown</span>
        </div>
        <div className="tp-grid">
          {visibleReps.sort((a, b) => (stats[b.id]?.arr || 0) - (stats[a.id]?.arr || 0)).map((rep) => {
            const s = stats[rep.id] || { accts: [], arr: 0, projAttainment: 0, capacityPct: 0, count: 0 };
            const overloaded = s.capacityPct > 110;
            const undercap = s.capacityPct < 60;
            const projTone = s.projAttainment >= 1 ? "up" : s.projAttainment >= 0.55 ? "fl" : "dn";
            const attDelta = s.projAttainment - rep.attainmentQ;
            const focused = focusRepId === rep.id;
            return (
              <div
                key={rep.id}
                data-tp-rep={rep.id}
                className={
                  "tp-card"
                  + (overloaded ? " tp-overload" : "")
                  + (undercap ? " tp-undercap" : "")
                  + (dragOver === rep.id ? " tp-drop-target" : "")
                  + (focused ? " tp-focused" : "")
                }
                onDragOver={onDragOver(rep.id)}
                onDragLeave={() => setDragOver(null)}
                onDrop={onDrop(rep.id)}
              >
                <div className="tp-card-h">
                  <div className="tp-card-rep">
                    <div className="tp-card-name">{rep.name}</div>
                    <div className="tp-card-pod">{rep.pod}</div>
                  </div>
                  <div className="tp-card-att-block">
                    <div className={"tp-card-att " + projTone}>{Math.round(s.projAttainment * 100)}%</div>
                    <div className={"tp-card-att-delta mono-num " + (attDelta > 0.02 ? "up" : attDelta < -0.02 ? "dn" : "dim")}>
                      {attDelta > 0 ? "▲ +" : attDelta < 0 ? "▼ −" : "— "}{Math.abs(Math.round(attDelta * 100))}pt
                    </div>
                  </div>
                </div>
                <div className="tp-card-meta">
                  <span className="dim">Quota</span><span className="mono-num">{window.RD.fmtMoneyShort(rep.quotaQ)}</span>
                  <span className="dim">ARR Book</span><span className="mono-num">{window.RD.fmtMoneyShort(s.arr)}</span>
                  <span className="dim">Accounts</span><span className="mono-num">{s.count}</span>
                </div>
                <div className="tp-cap">
                  <div className="tp-cap-bar">
                    <div
                      className={"tp-cap-fill " + (overloaded ? "over" : undercap ? "under" : "ok")}
                      style={{ width: Math.min(150, s.capacityPct) + "%" }}
                    />
                    <div className="tp-cap-target" style={{ left: "100%" }} />
                  </div>
                  <div className="tp-cap-foot">
                    <span className="dim">Utilization</span>
                    <span className={"mono-num " + (overloaded ? "dn" : undercap ? "fl" : "up")}>{Math.round(s.capacityPct)}%</span>
                  </div>
                </div>
                <div className="tp-accts">
                  {s.accts.length === 0 && <div className="tp-empty">no accounts — drag here</div>}
                  {s.accts.sort((a, b) => b.arr - a.arr).slice(0, 12).map((a) => (
                    <div
                      key={a.id}
                      className={"tp-acct seg-" + a.segment.toLowerCase()}
                      draggable
                      onDragStart={startDrag(a.id, rep.id)}
                      onDragEnd={() => { setDragging(null); setDragOver(null); }}
                      onClick={() => openPopout({ kind: "account", id: a.id })}
                      title="drag to move · click to open"
                    >
                      <span className="tp-acct-seg">{a.segment}</span>
                      <span className="tp-acct-name">{a.name}</span>
                      <span className="tp-acct-arr mono-num">{window.RD.fmtMoneyShort(a.arr)}</span>
                    </div>
                  ))}
                  {s.accts.length > 12 && <div className="tp-more dim">+{s.accts.length - 12} more</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ padding: "12px 14px", background: "var(--panel-2)", borderTop: "1px solid var(--hair-2)", fontSize: 10.5, color: "var(--muted)", lineHeight: 1.5, display: "flex", gap: 24, flexWrap: "wrap" }}>
        <span>● <b>Recommendations</b> update live as you drag accounts or change pods</span>
        <span>● <b>Utilization</b> uses load units: ENT 12 / MM 6 / SMB 2 · target = 100</span>
        <span>● <b>Hiring signals</b> fire when multiple territories exceed 110% with high org average</span>
        <span>● <b>Reset</b> reverts to current Salesforce-mapped ownership</span>
      </div>
    </>
  );
}

Object.assign(window, {
  TerritoryPlannerPage,
  hubTerritoryCapacitySnapshot,
  buildTerritoryRecommendations,
});
