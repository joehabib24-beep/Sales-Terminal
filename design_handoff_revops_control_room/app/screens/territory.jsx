/* =========================================================================
   TERRITORY PLANNER — drag accounts between reps, watch attainment shift live
   The CRO's pre-comp-planning tool.
   ========================================================================= */

const { useState: useStateTP, useMemo: useMemoTP } = React;

function TerritoryPlannerPage() {
  const { openPopout, setAIContext, setAI } = useApp();

  // Baseline assignment: each account currently mapped to a rep via their deals
  const baseline = useMemoTP(() => {
    const map = {};
    window.RD.REPS.forEach(r => { map[r.id] = []; });
    window.RD.ACCOUNTS.forEach(a => {
      const deals = window.RD.dealsForAccount(a.id);
      const owner = deals.length ? deals[0].ownerId : window.RD.REPS[0].id;
      if (map[owner]) map[owner].push(a.id);
      else map[window.RD.REPS[0].id].push(a.id);
    });
    return map;
  }, []);

  const [assignments, setAssignments] = useStateTP(baseline);
  const [dragging, setDragging] = useStateTP(null);
  const [dragOver, setDragOver] = useStateTP(null);
  const [filter, setFilter] = useStateTP("ALL");

  const pods = ["ALL", ...new Set(window.RD.REPS.map(r => r.pod))];
  const visibleReps = filter === "ALL" ? window.RD.REPS : window.RD.REPS.filter(r => r.pod === filter);

  // Compute per-rep stats from assignment
  const stats = useMemoTP(() => {
    const out = {};
    window.RD.REPS.forEach(rep => {
      const acctIds = assignments[rep.id] || [];
      const accts = acctIds.map(id => window.RD.findAccount(id)).filter(Boolean);
      const arr = accts.reduce((s, a) => s + a.arr, 0);
      const baselineAccts = (baseline[rep.id] || []).map(id => window.RD.findAccount(id)).filter(Boolean);
      const baselineArr = baselineAccts.reduce((s, a) => s+a.arr, 0);
      const arrShift = baselineArr > 0 ? (arr / baselineArr) : 1;
      const projAttainment = rep.attainmentQ * Math.min(1.6, Math.max(0.3, Math.pow(arrShift, 0.65)));
      const load = accts.reduce((s, a) => s + (a.segment === "ENT" ? 12 : a.segment === "MM" ? 6 : 2), 0);
      const capacityPct = (load / 100) * 100;
      out[rep.id] = { accts, arr, baselineArr, arrShift, projAttainment, load, capacityPct, count: accts.length };
    });
    return out;
  }, [assignments, baseline]);

  // Org-level rollups
  const orgStats = useMemoTP(() => {
    const totalQuota = window.RD.REPS.reduce((s,r) => s+r.quotaQ, 0);
    const totalProjAttainment = window.RD.REPS.reduce((s,r) => s + (stats[r.id]?.projAttainment || r.attainmentQ) * r.quotaQ, 0);
    const projPct = totalProjAttainment / totalQuota;
    const baselineAttainment = window.RD.REPS.reduce((s,r) => s + r.attainmentQ * r.quotaQ, 0) / totalQuota;
    const overloaded = window.RD.REPS.filter(r => (stats[r.id]?.capacityPct || 0) > 110).length;
    const undercap = window.RD.REPS.filter(r => (stats[r.id]?.capacityPct || 0) < 60).length;
    const totalAccts = Object.values(assignments).reduce((s,a) => s+a.length, 0);
    const dirty = JSON.stringify(assignments) !== JSON.stringify(baseline);
    return { totalQuota, projPct, baselineAttainment, overloaded, undercap, totalAccts, dirty };
  }, [stats, assignments, baseline]);

  // Drag handlers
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
      setDragging(null); setDragOver(null); return;
    }
    setAssignments(prev => {
      const next = { ...prev };
      next[dragging.fromRepId] = (next[dragging.fromRepId] || []).filter(id => id !== dragging.acctId);
      next[toRepId] = [...(next[toRepId] || []), dragging.acctId];
      return next;
    });
    setDragging(null); setDragOver(null);
  };

  const reset = () => setAssignments(baseline);

  return (
    <>
      {/* Org rollup */}
      <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
        <div className="kpi-cell"><div className="k">Reps</div><div className="v">{window.RD.REPS.length}</div></div>
        <div className="kpi-cell"><div className="k">Accounts in plan</div><div className="v">{orgStats.totalAccts}</div></div>
        <div className="kpi-cell"><div className="k">Total Quota Q</div><div className="v">{window.RD.fmtMoneyShort(orgStats.totalQuota)}</div></div>
        <div className="kpi-cell"><div className="k">Baseline Attainment</div><div className={"v " + (orgStats.baselineAttainment >= 1 ? "up" : "fl")}>{Math.round(orgStats.baselineAttainment*100)}%</div></div>
        <div className="kpi-cell"><div className="k">Projected Attainment</div><div className={"v " + (orgStats.projPct >= 1 ? "up" : orgStats.projPct >= 0.85 ? "fl" : "dn")}>{Math.round(orgStats.projPct*100)}%</div>
          <div className={"d mono-num " + (orgStats.projPct > orgStats.baselineAttainment ? "up" : orgStats.projPct < orgStats.baselineAttainment ? "dn" : "dim")}>
            {orgStats.projPct > orgStats.baselineAttainment ? "▲ +" : orgStats.projPct < orgStats.baselineAttainment ? "▼ −" : "— "}{Math.abs(Math.round((orgStats.projPct - orgStats.baselineAttainment)*100))}pt vs baseline
          </div>
        </div>
        <div className="kpi-cell" style={{cursor: orgStats.overloaded > 0 ? "pointer" : "default"}}>
          <div className="k">Overloaded {orgStats.overloaded > 0 && <span className="problem-dot"></span>}</div>
          <div className={"v " + (orgStats.overloaded > 0 ? "dn" : "up")}>{orgStats.overloaded}</div>
          <div className="d dim">capacity {">"} 110%</div>
        </div>
        <div className="kpi-cell">
          <div className="k">Under-utilized</div>
          <div className={"v " + (orgStats.undercap > 4 ? "fl" : "up")}>{orgStats.undercap}</div>
          <div className="d dim">capacity {"<"} 60%</div>
        </div>
      </div>

      <Tape label="TERRITORY PLAN"/>

      {/* Toolbar */}
      <div className="chip-row">
        <span className="dim" style={{fontSize:10, letterSpacing:".12em", fontWeight:700, marginRight:6}}>POD FILTER</span>
        {pods.map(p => (
          <Chip key={p} on={filter===p} onClick={() => setFilter(p)}>{p === "ALL" ? "ALL TEAMS" : p.replace("Pod ","")}</Chip>
        ))}
        <span style={{flex:1}}></span>
        {orgStats.dirty && (
          <>
            <span style={{fontSize:11, color:"var(--accent)", fontWeight:700, marginRight:10}}>● UNSAVED CHANGES</span>
            <span className="btn" onClick={reset}>↺ RESET TO BASELINE</span>
          </>
        )}
        <span className="btn primary" onClick={() => {
          setAIContext({ _label:"Territory plan", baselineAttainment: Math.round(orgStats.baselineAttainment*100), projectedAttainment: Math.round(orgStats.projPct*100), overloaded: orgStats.overloaded, undercap: orgStats.undercap });
          setAI(true);
        }}>ASK CLAUDE TO REVIEW PLAN ↗</span>
      </div>

      <div className="zone" style={{marginTop:0}}>
        <div className="zone-h">
          <span>REP TERRITORIES · DRAG ACCOUNTS BETWEEN CARDS</span>
          <span className="dim">{visibleReps.length} reps shown</span>
        </div>
        <div className="tp-grid">
          {visibleReps.sort((a,b) => (stats[b.id]?.arr || 0) - (stats[a.id]?.arr || 0)).map(rep => {
            const s = stats[rep.id] || { accts: [], arr: 0, projAttainment: 0, capacityPct: 0, count: 0 };
            const overloaded = s.capacityPct > 110;
            const undercap = s.capacityPct < 60;
            const projTone = s.projAttainment >= 1 ? "up" : s.projAttainment >= 0.55 ? "fl" : "dn";
            const attDelta = s.projAttainment - rep.attainmentQ;
            return (
              <div key={rep.id} className={"tp-card" + (overloaded ? " tp-overload" : "") + (undercap ? " tp-undercap" : "") + (dragOver === rep.id ? " tp-drop-target" : "")}
                   onDragOver={onDragOver(rep.id)}
                   onDragLeave={() => setDragOver(null)}
                   onDrop={onDrop(rep.id)}>
                <div className="tp-card-h">
                  <div className="tp-card-rep">
                    <div className="tp-card-name">{rep.name}</div>
                    <div className="tp-card-pod">{rep.pod}</div>
                  </div>
                  <div className="tp-card-att-block">
                    <div className={"tp-card-att " + projTone}>{Math.round(s.projAttainment*100)}%</div>
                    <div className={"tp-card-att-delta mono-num " + (attDelta > 0.02 ? "up" : attDelta < -0.02 ? "dn" : "dim")}>
                      {attDelta > 0 ? "▲ +" : attDelta < 0 ? "▼ −" : "— "}{Math.abs(Math.round(attDelta*100))}pt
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
                    <div className={"tp-cap-fill " + (overloaded ? "over" : undercap ? "under" : "ok")}
                         style={{width: Math.min(150, s.capacityPct) + "%"}}></div>
                    <div className="tp-cap-target" style={{left: "100%"}}></div>
                  </div>
                  <div className="tp-cap-foot">
                    <span className="dim">Capacity</span>
                    <span className={"mono-num " + (overloaded ? "dn" : undercap ? "fl" : "up")}>{Math.round(s.capacityPct)}%</span>
                  </div>
                </div>
                <div className="tp-accts">
                  {s.accts.length === 0 && <div className="tp-empty">no accounts — drag here</div>}
                  {s.accts.sort((a,b) => b.arr - a.arr).slice(0, 12).map(a => (
                    <div key={a.id}
                         className={"tp-acct seg-" + a.segment.toLowerCase()}
                         draggable
                         onDragStart={startDrag(a.id, rep.id)}
                         onDragEnd={() => { setDragging(null); setDragOver(null); }}
                         onClick={() => openPopout({kind:"account", id:a.id})}
                         title="drag to move · click to open">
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

      {/* Help footer */}
      <div style={{padding:"12px 14px", background:"var(--panel-2)", borderTop:"1px solid var(--hair-2)", fontSize:10.5, color:"var(--muted)", lineHeight:1.5, display:"flex", gap:24, flexWrap:"wrap"}}>
        <span>● <b>Drag accounts</b> between rep cards to model new territory assignments</span>
        <span>● <b>Capacity</b> uses load units: ENT 12 / MM 6 / SMB 2 · target = 100</span>
        <span>● <b>Projected attainment</b> scales with ARR book shift vs baseline</span>
        <span>● <b>Reset</b> reverts to current Salesforce-mapped ownership</span>
      </div>
    </>
  );
}

Object.assign(window, { TerritoryPlannerPage });
