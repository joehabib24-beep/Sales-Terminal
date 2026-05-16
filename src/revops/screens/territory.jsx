/* =========================================================================
   TERRITORY & CAPACITY — drag accounts between reps, hiring & utilization signals
   ========================================================================= */

const { useState: useStateTP, useMemo: useMemoTP, useEffect: useEffectTP } = React;

const TERRITORY_SEGMENT_LS_KEY = "rcr_territory_segment_by";
/** @typedef {"account"|"industry"|"location"|"cohort"} TerritorySegmentBy */

function normalizeTerritorySegmentBy(v) {
  const x = String(v || "").trim();
  if (x === "account" || x === "industry" || x === "location" || x === "cohort") return x;
  return "account";
}

function readTerritorySegmentByFromLS() {
  try {
    return normalizeTerritorySegmentBy(localStorage.getItem(TERRITORY_SEGMENT_LS_KEY));
  } catch (e) {
    return "account";
  }
}

/** Industry / vertical: account.vertical, optional account.industry, else first deal.vertical */
function territoryIndustryLabel(RD, a) {
  const direct = (a && (a.industry || a.vertical)) ? String(a.industry || a.vertical).trim() : "";
  if (direct) return direct;
  const deals = RD.dealsForAccount(a.id);
  const d = deals.find((x) => x.vertical) || deals[0];
  if (d && d.vertical) return String(d.vertical).trim();
  return "Unspecified";
}

/** Region macro: account.region, else first deal.region */
function territoryLocationLabel(RD, a) {
  const direct = a && a.region != null && String(a.region).trim() ? String(a.region).trim() : "";
  if (direct) return direct;
  const deals = RD.dealsForAccount(a.id);
  const d = deals.find((x) => x.region) || deals[0];
  if (d && d.region) return String(d.region).trim();
  return "Unspecified";
}

/** Cohort = ENT / MM / SMB (account book segment); fallback from deal.segment */
function territoryCohortLabel(RD, a) {
  const s = a && a.segment;
  if (s === "ENT" || s === "MM" || s === "SMB") return s;
  const deals = RD.dealsForAccount(a.id);
  const d = deals.find((x) => x.segment) || deals[0];
  if (d && d.segment) return String(d.segment);
  return "Other";
}

/**
 * @param {typeof window.RD} RD
 * @param {*} a
 * @param {TerritorySegmentBy} mode
 */
function territoryGroupLabelForAccount(RD, a, mode) {
  if (mode === "account") return "";
  if (mode === "industry") return territoryIndustryLabel(RD, a);
  if (mode === "location") return territoryLocationLabel(RD, a);
  return territoryCohortLabel(RD, a);
}

function accountLoadUnits(a) {
  return a.segment === "ENT" ? 12 : a.segment === "MM" ? 6 : 2;
}

/**
 * @param {typeof window.RD} RD
 * @param {*} accts
 * @param {TerritorySegmentBy} mode
 */
function buildTerritoryDisplayRows(RD, accts, mode, maxAccounts = 12) {
  if (!accts.length) return { rows: [], tailHint: "", hiddenAccts: 0 };

  if (mode === "account") {
    const sorted = accts.slice().sort((x, y) => y.arr - x.arr);
    const shown = sorted.slice(0, maxAccounts);
    return {
      rows: shown.map((a) => ({ kind: "acct", a })),
      tailHint: sorted.length > maxAccounts ? `+${sorted.length - maxAccounts} more` : "",
      hiddenAccts: Math.max(0, sorted.length - maxAccounts),
    };
  }

  const byLabel = new Map();
  accts.forEach((a) => {
    const label = territoryGroupLabelForAccount(RD, a, mode);
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label).push(a);
  });
  const sections = [];
  byLabel.forEach((items, label) => {
    items.sort((x, y) => y.arr - x.arr);
    const arr = items.reduce((s, x) => s + x.arr, 0);
    const load = items.reduce((s, x) => s + accountLoadUnits(x), 0);
    sections.push({ label, items, arr, load });
  });
  sections.sort((x, y) => y.arr - x.arr);

  const rows = [];
  let nAcct = 0;
  for (const sec of sections) {
    if (nAcct >= maxAccounts) break;
    const room = maxAccounts - nAcct;
    const take = Math.min(sec.items.length, room);
    if (take === 0) continue;
    rows.push({ kind: "hdr", label: sec.label, total: sec.items.length, arr: sec.arr, load: sec.load, take });
    for (let i = 0; i < take; i++) rows.push({ kind: "acct", a: sec.items[i] });
    nAcct += take;
  }

  const hiddenAccts = accts.length - nAcct;
  return {
    rows,
    tailHint: hiddenAccts > 0 ? `+${hiddenAccts} more accounts` : "",
    hiddenAccts,
  };
}

function territorySegmentModeLabel(mode) {
  if (mode === "industry") return "industry (vertical)";
  if (mode === "location") return "location (region)";
  if (mode === "cohort") return "cohort (ENT/MM/SMB)";
  return "account";
}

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
  const segBy = opts?.territorySegmentBy || "account";
  const segCtx = segBy !== "account" ? ` · books sliced by ${territorySegmentModeLabel(segBy)}` : "";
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
    const cohortBoost = segBy === "cohort" ? 4 : 0;
    recs.push({
      id: "hire",
      severity: "dn",
      title: future ? `Plan ${hires} ${topSeg} hire${hires > 1 ? "s" : ""} · ${period?.span || "next period"}` : `Hire ${hires} ${topSeg} rep${hires > 1 ? "s" : ""}`,
      detail: `${overloaded.length} territories >110% · org avg ${Math.round(avgUtil)}% utilization${segCtx}`,
      score: 90 + overloaded.length + cohortBoost,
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
      targetRepId: target.id,
      kind: "rebalance",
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
      detail: `Org avg ${Math.round(avgUtil)}% utilization · drag accounts to model changes${segCtx}`,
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
  const yearMult = meta.yearMult ?? 1;
  if (meta.isFuture) avgUtil *= 1.06 * yearMult;
  else if (meta.isPast) avgUtil *= 0.94 * yearMult;
  else avgUtil *= yearMult;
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

function suggestRebalanceMoves(RD, assignments, fromRepId, toRepId, maxMoves = 3) {
  const acctIds = [...(assignments[fromRepId] || [])];
  const accts = acctIds.map((id) => RD.findAccount(id)).filter(Boolean);
  accts.sort((a, b) => accountLoadUnits(b) - accountLoadUnits(a) || b.arr - a.arr);
  return accts.slice(0, maxMoves).map((a) => ({
    acctId: a.id,
    acctName: a.name,
    segment: a.segment,
    arr: a.arr,
    fromRepId,
    toRepId,
  }));
}

function applyTerritoryMoves(assignments, moves) {
  const next = { ...assignments };
  moves.forEach((m) => {
    next[m.fromRepId] = (next[m.fromRepId] || []).filter((id) => id !== m.acctId);
    next[m.toRepId] = [...(next[m.toRepId] || []), m.acctId];
  });
  return next;
}

function exportTerritoryPlanCSV(RD, assignments, stats, territorySegmentBy) {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const metaRow = [`# territory_segment_by=${territorySegmentBy}`];
  const lines = [metaRow];

  if (territorySegmentBy === "account") {
    const header = ["Rep", "Pod", "segment_mode", "Group", "Accounts", "ARR", "Utilization %", "Projected attainment %"];
    lines.push(header);
    RD.REPS.forEach((rep) => {
      const s = stats[rep.id] || {};
      lines.push([
        rep.name,
        rep.pod,
        territorySegmentBy,
        "—",
        s.count || 0,
        s.arr || 0,
        Math.round(s.capacityPct || 0),
        Math.round((s.projAttainment || 0) * 100),
      ]);
    });
  } else {
    const header = [
      "Rep", "Pod", "segment_mode", "Group",
      "Accounts in group", "ARR in group", "Load units (group)",
      "Rep utilization %", "Rep projected attainment %",
    ];
    lines.push(header);
    RD.REPS.forEach((rep) => {
      const s = stats[rep.id] || {};
      const acctIds = assignments[rep.id] || [];
      const accts = acctIds.map((id) => RD.findAccount(id)).filter(Boolean);
      const by = new Map();
      accts.forEach((a) => {
        const g = territoryGroupLabelForAccount(RD, a, territorySegmentBy);
        if (!by.has(g)) by.set(g, []);
        by.get(g).push(a);
      });
      const groups = [...by.entries()].map(([label, items]) => ({
        label,
        items,
        arr: items.reduce((sum, x) => sum + x.arr, 0),
        load: items.reduce((sum, x) => sum + accountLoadUnits(x), 0),
      }));
      groups.sort((a, b) => b.arr - a.arr);
      if (!groups.length) {
        lines.push([
          rep.name,
          rep.pod,
          territorySegmentBy,
          "—",
          0,
          0,
          0,
          Math.round(s.capacityPct || 0),
          Math.round((s.projAttainment || 0) * 100),
        ]);
      } else {
        groups.forEach((g) => {
          lines.push([
            rep.name,
            rep.pod,
            territorySegmentBy,
            g.label,
            g.items.length,
            g.arr,
            g.load,
            Math.round(s.capacityPct || 0),
            Math.round((s.projAttainment || 0) * 100),
          ]);
        });
      }
    });
  }

  const csv = lines.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "territory-capacity-plan.csv";
  a.click();
  URL.revokeObjectURL(url);
  try {
    window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "Territory plan exported · " + territorySegmentBy + " view · ready for SFDC import" } }));
  } catch (e) {}
}

function TerritoryRecommendations({
  recs, onFocusRep, previewRecId, previewMoves, onPreviewRebalance, onApplyPreview, onClearPreview,
}) {
  if (!recs?.length) return null;
  return (
    <div className="tp-recs zone" style={{ marginTop: 0 }}>
      <div className="zone-h">
        <span>LIVE RECOMMENDATIONS · HIRING & UTILIZATION</span>
        <span className="dim">{recs.length} signal{recs.length !== 1 ? "s" : ""}</span>
      </div>
      <ul className="tp-recs-list">
        {recs.map((r) => (
          <li key={r.id} className={"tp-rec " + (r.severity || "fl") + (previewRecId === r.id ? " tp-rec-previewing" : "")}>
            <div className="tp-rec-main">
              <span className={"tp-rec-dot " + (r.severity || "fl")} aria-hidden="true" />
              <div className="tp-rec-text">
                <b>{r.title}</b>
                <span className="dim">{r.detail}</span>
                {previewRecId === r.id && previewMoves?.length > 0 && (
                  <ul className="tp-preview-moves">
                    {previewMoves.map((m) => (
                      <li key={m.acctId}>
                        <span className="tp-acct-seg">{m.segment}</span> {m.acctName}
                        <span className="dim">
                          {" → "}
                          {window.RD.REPS.find((rep) => rep.id === m.toRepId)?.name.split(" ")[0]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="tp-rec-actions">
              {r.kind === "rebalance" && r.targetRepId && onPreviewRebalance && (
                previewRecId === r.id ? (
                  <>
                    <button type="button" className="tp-rec-go primary" onClick={onApplyPreview}>
                      Apply
                    </button>
                    <button type="button" className="tp-rec-go" onClick={onClearPreview}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" className="tp-rec-go" onClick={() => onPreviewRebalance(r)}>
                    Preview moves
                  </button>
                )
              )}
              {r.repId && onFocusRep && (
                <button type="button" className="tp-rec-go" onClick={() => onFocusRep(r.repId)}>
                  Focus rep ↗
                </button>
              )}
            </div>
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
  const [utilFilter, setUtilFilter] = useStateTP(null);
  const [previewRecId, setPreviewRecId] = useStateTP(null);
  const [previewMoves, setPreviewMoves] = useStateTP([]);
  const [territorySegmentBy, setTerritorySegmentBy] = useStateTP(readTerritorySegmentByFromLS);

  useEffectTP(() => {
    try {
      localStorage.setItem(TERRITORY_SEGMENT_LS_KEY, territorySegmentBy);
    } catch (e) {}
  }, [territorySegmentBy]);

  const hubPeriod = useMemoTP(
    () => (window.readHubPeriod ? window.readHubPeriod() : { when: "current", grain: "quarter", year: 2026 }),
    []
  );
  const periodMeta = useMemoTP(
    () => (window.hubPeriodMeta ? window.hubPeriodMeta(hubPeriod) : {}),
    [hubPeriod]
  );

  const pods = ["ALL", ...new Set(window.RD.REPS.map((r) => r.pod))];
  let visibleReps = filter === "ALL"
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
    () => buildTerritoryRecommendations(window.RD, stats, orgStats, { period: periodMeta, territorySegmentBy }),
    [stats, orgStats, periodMeta, territorySegmentBy]
  );

  if (utilFilter === "overloaded") {
    visibleReps = visibleReps.filter((r) => (stats[r.id]?.capacityPct || 0) > 110);
  }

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

  const reset = () => {
    setAssignments(baseline);
    setFocusRepId(null);
    setUtilFilter(null);
    setPreviewRecId(null);
    setPreviewMoves([]);
  };

  const toggleOverloadedFilter = () => {
    setUtilFilter((f) => {
      const next = f === "overloaded" ? null : "overloaded";
      if (next === "overloaded") {
        const first = window.RD.REPS.find((r) => (stats[r.id]?.capacityPct || 0) > 110);
        if (first) onFocusRep(first.id);
      }
      return next;
    });
  };

  const onPreviewRebalance = (rec) => {
    const moves = suggestRebalanceMoves(window.RD, assignments, rec.repId, rec.targetRepId);
    setPreviewRecId(rec.id);
    setPreviewMoves(moves);
    onFocusRep(rec.repId);
  };

  const onApplyPreview = () => {
    if (!previewMoves.length) return;
    const n = previewMoves.length;
    setAssignments((prev) => applyTerritoryMoves(prev, previewMoves));
    const targetId = previewMoves[0]?.toRepId;
    setPreviewRecId(null);
    setPreviewMoves([]);
    if (targetId) onFocusRep(targetId);
    try {
      window.dispatchEvent(new CustomEvent("rcr-toast", { detail: { text: "Territory rebalance applied · " + n + " account(s) moved" } }));
    } catch (e) {}
  };

  const onClearPreview = () => {
    setPreviewRecId(null);
    setPreviewMoves([]);
  };

  return (
    <>
      <div className="kpi-strip" data-tour="territory-planner" style={{ gridTemplateColumns: "repeat(8, 1fr)" }}>
        <div className="kpi-cell"><div className="k">Reps</div><div className="v">{window.RD.REPS.length}</div></div>
        <div className="kpi-cell"><div className="k">Accounts in plan</div><div className="v">{orgStats.totalAccts}</div></div>
        <div className="kpi-cell">
          <div className="k">Avg utilization</div>
          <div className={"v " + (orgStats.avgUtil > 105 ? "dn" : orgStats.avgUtil < 70 ? "fl" : "up")}>{Math.round(orgStats.avgUtil)}%</div>
          <div className="d dim">target band 85–100% · {periodMeta.span || "current quarter"}</div>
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
        <div
          className={"kpi-cell" + (orgStats.overloaded > 0 ? " kpi-cell-click" : "") + (utilFilter === "overloaded" ? " kpi-cell-active" : "")}
          style={{ cursor: orgStats.overloaded > 0 ? "pointer" : "default" }}
          onClick={() => orgStats.overloaded > 0 && toggleOverloadedFilter()}
          title={orgStats.overloaded > 0 ? "Filter to overloaded reps (>110% util)" : undefined}
        >
          <div className="k">Overloaded {orgStats.overloaded > 0 && <span className="problem-dot"></span>}</div>
          <div className={"v " + (orgStats.overloaded > 0 ? "dn" : "up")}>{orgStats.overloaded}</div>
          <div className="d dim">capacity {">"} 110% {utilFilter === "overloaded" ? "· filter on" : ""}</div>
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

      <TerritoryRecommendations
        recs={recommendations}
        onFocusRep={onFocusRep}
        previewRecId={previewRecId}
        previewMoves={previewMoves}
        onPreviewRebalance={onPreviewRebalance}
        onApplyPreview={onApplyPreview}
        onClearPreview={onClearPreview}
      />

      <div className="chip-row" style={{ flexWrap: "wrap", rowGap: 8 }}>
        <span className="dim" style={{ fontSize: 10, letterSpacing: ".12em", fontWeight: 700, marginRight: 6 }}>POD FILTER</span>
        {pods.map((p) => (
          <Chip key={p} on={filter === p} onClick={() => setFilter(p)}>{p === "ALL" ? "ALL TEAMS" : p.replace("Pod ", "")}</Chip>
        ))}
        <span className="dim" style={{ fontSize: 10, letterSpacing: ".12em", fontWeight: 700, margin: "0 10px 0 18px" }}>BOOK VIEW</span>
        {[
          { id: "account", label: "ACCOUNT" },
          { id: "industry", label: "INDUSTRY" },
          { id: "location", label: "LOCATION" },
          { id: "cohort", label: "COHORT" },
        ].map((seg) => (
          <Chip key={seg.id} on={territorySegmentBy === seg.id} onClick={() => setTerritorySegmentBy(seg.id)}>
            {seg.label}
          </Chip>
        ))}
        <span style={{ flex: 1 }}></span>
        {utilFilter === "overloaded" && (
          <Chip on onClick={() => setUtilFilter(null)}>OVERLOADED FILTER ✕</Chip>
        )}
        <span className="btn" onClick={() => exportTerritoryPlanCSV(window.RD, assignments, stats, territorySegmentBy)} title="Download rep assignments and utilization">
          EXPORT PLAN ↓
        </span>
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
            territorySegmentBy: territorySegmentModeLabel(territorySegmentBy),
            recommendations: recommendations.map((r) => r.title).join("; "),
          });
          setAI(true);
        }}>ASK CLAUDE TO REVIEW PLAN ↗</span>
      </div>

      <div className="zone" style={{ marginTop: 0 }}>
        <div className="zone-h">
          <span>
            REP TERRITORIES · DRAG ACCOUNTS BETWEEN CARDS
            {territorySegmentBy !== "account" && (
              <span className="dim"> · grouped by {territorySegmentModeLabel(territorySegmentBy)}</span>
            )}
          </span>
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
                  {(() => {
                    const view = buildTerritoryDisplayRows(window.RD, s.accts, territorySegmentBy, 12);
                    return (
                      <>
                        {view.rows.map((row, idx) => {
                          if (row.kind === "hdr") {
                            const partial = row.take < row.total;
                            return (
                              <div key={"hdr-" + rep.id + "-" + row.label + "-" + idx} className="tp-grp-hdr">
                                <span className="tp-grp-hdr-label">{row.label}</span>
                                <span className="tp-grp-hdr-meta mono-num">
                                  {row.take}/{row.total} acct{row.total !== 1 ? "s" : ""}
                                  {" · "}
                                  {window.RD.fmtMoneyShort(row.arr)}
                                  {" · "}
                                  {row.load} load
                                  {partial ? " · truncated" : ""}
                                </span>
                              </div>
                            );
                          }
                          const a = row.a;
                          return (
                            <div
                              key={a.id}
                              className={"tp-acct seg-" + String(a.segment || "smb").toLowerCase()}
                              draggable
                              onDragStart={startDrag(a.id, rep.id)}
                              onDragEnd={() => { setDragging(null); setDragOver(null); }}
                              onClick={() => openPopout({ kind: "account", id: a.id })}
                              title="drag to move · click to open"
                            >
                              <span className="tp-acct-seg">{a.segment || "—"}</span>
                              <span className="tp-acct-name">{a.name}</span>
                              <span className="tp-acct-arr mono-num">{window.RD.fmtMoneyShort(a.arr)}</span>
                            </div>
                          );
                        })}
                        {view.tailHint && <div className="tp-more dim">{view.tailHint}</div>}
                      </>
                    );
                  })()}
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
        <span>● <b>Book view</b> switches grouping on cards (persisted) · industry uses account vertical; location uses region</span>
      </div>
    </>
  );
}

Object.assign(window, {
  TerritoryPlannerPage,
  hubTerritoryCapacitySnapshot,
  buildTerritoryRecommendations,
});
