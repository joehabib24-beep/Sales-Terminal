/* =========================================================================
   DEALS — virtualized pipeline grid
   - Inline-edit cells (close date, amount, stage, next step)
   - Bulk select + bulk action bar
   - Sortable columns (saved sort)
   - Drag-to-reorder columns
   - Composing filter chips
   - Click row → opens DealPopout (frosted)
   ========================================================================= */

const { useState, useMemo, useRef, useEffect, useCallback } = React;

// ---------- column schema ----------
const DEAL_COLUMNS = [
  { id: "sel",       label: "",            width: 28,  sortable: false, sticky: true },
  { id: "risk",      label: "R",           width: 26,  sortable: true,  align:"center" },
  { id: "id",        label: "ID",          width: 84,  sortable: true },
  { id: "account",   label: "Account",     width: 200, sortable: true },
  { id: "stage",     label: "Stage",       width: 110, sortable: true,  editable: true },
  { id: "forecast",  label: "FCST",        width: 80,  sortable: true,  editable: true },
  { id: "amount",    label: "Amount",      width: 90,  sortable: true,  editable: true,  align:"right" },
  { id: "probability", label: "P",         width: 50,  sortable: true,  align:"right" },
  { id: "weighted",  label: "Wgt",         width: 80,  sortable: true,  align:"right" },
  { id: "closeDate", label: "Close",       width: 96,  sortable: true,  editable: true },
  { id: "owner",     label: "Owner",       width: 130, sortable: true },
  { id: "segment",   label: "Seg",         width: 50,  sortable: true },
  { id: "region",    label: "Reg",         width: 60,  sortable: true },
  { id: "stageAge",  label: "Age",         width: 50,  sortable: true,  align:"right" },
  { id: "lastActivity", label: "LastAct",  width: 60,  sortable: true,  align:"right" },
  { id: "competitor", label: "vs",         width: 90,  sortable: true },
  { id: "nextStep",  label: "Next Step",   width: 200, sortable: true,  editable: true }
];

// ---------- helpers ----------
const sortBy = (rows, key, dir) => {
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = a[key], vb = b[key];
    if (typeof va === "number") return (va - vb) * sign;
    return ("" + va).localeCompare("" + vb) * sign;
  });
};

const STAGE_COLOR = {
  "Discovery":   "b1",
  "SQL":         "b2",
  "Proposal":    "b3",
  "Negotiation": "b4",
  "Verbal":      "b5",
  "Closed Won":  "n",
  "Closed Lost": "c"
};

function StageTag({ stage }) {
  const cls = stage === "Closed Won" ? "n"
            : stage === "Closed Lost" ? "c"
            : stage === "Verbal" ? "w"
            : stage === "Negotiation" ? "w"
            : "b";
  return <span className={"tag " + cls}>{stage}</span>;
}

function FcstTag({ f }) {
  const cls = f === "Commit" ? "n" : f === "Best Case" ? "w" : f === "Closed" ? "n" : "b";
  return <span className={"tag " + cls}>{f}</span>;
}

function RiskCell({ score }) {
  if (score === 0) return <span className="dim mono-num">—</span>;
  const cls = score > 70 ? "dn" : score > 40 ? "fl" : "up";
  const showPulse = score > 70;
  return (
    <span className={cls + " mono-num"} style={{display:"inline-flex", alignItems:"center", gap:4, fontWeight:700}}>
      {showPulse && <span className="problem-dot" style={{width:5, height:5, marginRight:0}}></span>}
      {score}
    </span>
  );
}


function SavedViewsBar({ setFilters, setSearch }) {
  const views = window.SAVED_VIEWS || [];
  const apply = (v) => {
    setSearch("");
    const f = {};
    if (v.filter === "commit") f.forecast = "Commit";
    if (v.filter === "whales") f.whales = true;
    if (v.filter === "stalled") f.problem = true;
    if (v.filter === "risk") f.openOnly = true;
    if (v.filter === "cold") f.openOnly = true;
    setFilters(f);
  };
  return (
    <div className="chip-row saved-views-bar">
      <span className="dim" style={{ fontSize: 10, fontWeight: 700, letterSpacing: ".1em" }}>SAVED VIEWS</span>
      {views.filter(v => v.route === "deals").map(v => (
        <span key={v.name} className="chip" onClick={() => apply(v)}>{v.name}</span>
      ))}
    </div>
  );
}

// ---------- DEALS PAGE ----------
function DealsPage() {
  const { openPopout, setAIContext, setAI, tweaks, setRoute, scope } = useApp();

  // Filter state -----------------------------------------------------------
  const [filters, setFilters] = useState({});
  const [search, setSearch] = useState("");

  // Sort -------------------------------------------------------------------
  const [sort, setSort] = useState(() => {
    try { return JSON.parse(localStorage.getItem("v2_deals_sort")) || { key: "amount", dir: "desc" }; }
    catch (e) { return { key: "amount", dir: "desc" }; }
  });
  useEffect(() => {
    try { localStorage.setItem("v2_deals_sort", JSON.stringify(sort)); } catch (e) {}
  }, [sort]);

  // Columns + drag-reorder -------------------------------------------------
  const [columns, setColumns] = useState(DEAL_COLUMNS);
  const dragId = useRef(null);
  const onColDragStart = (id) => (dragId.current = id);
  const onColDragOver = (id, e) => { e.preventDefault(); };
  const onColDrop = (id) => {
    if (!dragId.current || dragId.current === id) return;
    setColumns(cols => {
      const from = cols.findIndex(c => c.id === dragId.current);
      const to   = cols.findIndex(c => c.id === id);
      if (from < 0 || to < 0) return cols;
      const next = cols.slice();
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      return next;
    });
    dragId.current = null;
  };

  // Selection --------------------------------------------------------------
  const [selected, setSelected] = useState(() => new Set());
  const toggleSel = (id) =>
    setSelected(s => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });

  // Inline edits — overlay on top of base data ----------------------------
  const [edits, setEdits] = useState(() => {
    try { return JSON.parse(localStorage.getItem("v2_deals_edits")) || {}; }
    catch (e) { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem("v2_deals_edits", JSON.stringify(edits)); } catch (e) {}
  }, [edits]);

  const applyEdit = (id, key, value) => {
    setEdits(e => ({ ...e, [id]: { ...(e[id] || {}), [key]: value } }));
    if (key === "stage" && value === "Closed Won" && tweaks.featCelebrationToasts !== false) {
      const d = window.RD.findDeal(id);
      window.dispatchEvent(new CustomEvent("rcr-toast", {
        detail: { text: "Won — " + (d ? d.account : id) + " · " + window.RD.fmtMoney(d ? d.amount : 0) },
      }));
    }
  };

  // Compose row data ------------------------------------------------------
  const allRows = useMemo(() => {
    const pool = window.RD.visibleDeals ? window.RD.visibleDeals(scope) : window.RD.DEALS;
    return pool.map(d => {
      const ov = edits[d.id] || {};
      const merged = { ...d, ...ov };
      const amount = +merged.amount;
      merged.amount = amount;
      merged.weighted = Math.round(amount * merged.probability);
      return merged;
    });
  }, [edits, scope]);

  // Filter/search ---------------------------------------------------------
  const filteredRows = useMemo(() => {
    const cfg = window.getScoringConfig ? window.getScoringConfig() : null;
    const riskProblemMin = cfg ? cfg.dealRisk.problemMin : 70;
    let rows = allRows;
    if (filters.stage) rows = rows.filter(r => r.stage === filters.stage);
    if (filters.forecast) rows = rows.filter(r => r.forecast === filters.forecast);
    if (filters.segment) rows = rows.filter(r => r.segment === filters.segment);
    if (filters.region) rows = rows.filter(r => r.region === filters.region);
    if (filters.owner) rows = rows.filter(r => r.owner === filters.owner);
    if (filters.problem) rows = rows.filter(r => r.riskScore >= riskProblemMin);
    if (filters.openOnly) rows = rows.filter(r => !r.stage.startsWith("Closed"));
    if (filters.thisQuarter) rows = rows.filter(r => r.closeOffset >= 0 && r.closeOffset <= 60);
    if (filters.whales) rows = rows.filter(r => r.amount >= 500000);
    if (search) {
      const s = search.toLowerCase();
      rows = rows.filter(r =>
        r.account.toLowerCase().includes(s) ||
        r.id.toLowerCase().includes(s) ||
        r.owner.toLowerCase().includes(s) ||
        (r.competitor || "").toLowerCase().includes(s)
      );
    }
    return rows;
  }, [allRows, filters, search]);

  const sortedRows = useMemo(() => sortBy(filteredRows, sort.key, sort.dir), [filteredRows, sort]);

  // Header KPI rollup -----------------------------------------------------
  const rollup = useMemo(() => {
    const open = sortedRows.filter(r => !r.stage.startsWith("Closed"));
    const totalAmt = open.reduce((s, r) => s + r.amount, 0);
    const wgtAmt = open.reduce((s, r) => s + r.weighted, 0);
    const commit = sortedRows.filter(r => r.forecast === "Commit").reduce((s, r) => s + r.amount, 0);
    const best   = sortedRows.filter(r => r.forecast === "Best Case").reduce((s, r) => s + r.amount, 0);
    const riskMin = window.getScoringConfig ? window.getScoringConfig().dealRisk.problemMin : 70;
    const stalled = open.filter(r => r.riskScore >= riskMin).length;
    const slipped = sortedRows.filter(r => r.slippedQ).length;
    return { count: open.length, totalAmt, wgtAmt, commit, best, stalled, slipped };
  }, [sortedRows]);

  // Bulk action -----------------------------------------------------------
  const bulkAction = (action) => {
    if (selected.size === 0) return;
    const ids = [...selected];
    if (action === "advance") {
      const stages = ["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won"];
      setEdits(e => {
        const n = { ...e };
        ids.forEach(id => {
          const cur = (n[id] && n[id].stage) || (window.RD.DEALS.find(d => d.id === id) || {}).stage;
          const i = stages.indexOf(cur);
          if (i >= 0 && i < stages.length - 1) n[id] = { ...(n[id]||{}), stage: stages[i+1] };
        });
        return n;
      });
    } else if (action === "commit") {
      setEdits(e => { const n = { ...e }; ids.forEach(id => n[id] = { ...(n[id]||{}), forecast: "Commit" }); return n; });
    } else if (action === "best") {
      setEdits(e => { const n = { ...e }; ids.forEach(id => n[id] = { ...(n[id]||{}), forecast: "Best Case" }); return n; });
    } else if (action === "pipeline") {
      setEdits(e => { const n = { ...e }; ids.forEach(id => n[id] = { ...(n[id]||{}), forecast: "Pipeline" }); return n; });
    } else if (action === "ai") {
      const sample = ids.slice(0, 12).map(id => {
        const r = sortedRows.find(x => x.id === id);
        return r && {
          account:r.account, stage:r.stage, amount:r.amount, owner:r.owner,
          forecast:r.forecast, closeDate:r.closeDate, risk:r.riskScore,
          flags:r.riskFactors
        };
      }).filter(Boolean);
      setAIContext({ _label: ids.length + " selected deals", deals: sample });
      setAI(true);
    }
    if (action !== "ai") setSelected(new Set());
  };

  // KPI strip values ------------------------------------------------------
  return (
    <>
      <DealsKpis r={rollup} />
      {tweaks.featSavedViewsBar !== false && <SavedViewsBar setFilters={setFilters} setSearch={setSearch} />}
      <Tape />
      <DealsFilters filters={filters} setFilters={setFilters}
                    search={search} setSearch={setSearch}
                    rowCount={sortedRows.length}/>
      {tweaks.featDealsBulkActions !== false && selected.size > 0 && <BulkBar count={selected.size} bulkAction={bulkAction} clear={() => setSelected(new Set())}/>}
      <DealsGrid
        columns={columns} rows={sortedRows} sort={sort} setSort={setSort}
        selected={selected} toggleSel={toggleSel}
        applyEdit={applyEdit}
        onColDragStart={onColDragStart} onColDragOver={onColDragOver} onColDrop={onColDrop}
        openDeal={(id) => openPopout({ kind:"deal", id })}
      />
    </>
  );
}

// ---------- KPI strip ----------
function DealsKpis({ r }) {
  const stalled = r.stalled;
  return (
    <div className="kpi-strip" style={{gridTemplateColumns:"repeat(7, 1fr)"}}>
      <div className="kpi-cell" data-hub-focus="open-deals"><div className="k">Open Deals</div><div className="v">{r.count}</div><div className="d dim">in view</div></div>
      <div className="kpi-cell" data-hub-focus="open-pipe"><div className="k">Open Pipe</div><div className="v">{window.RD.fmtMoneyShort(r.totalAmt)}</div><div className="d dim">unweighted</div></div>
      <div className="kpi-cell"><div className="k">Weighted</div><div className="v">{window.RD.fmtMoneyShort(r.wgtAmt)}</div><div className="d dim">prob × amt</div></div>
      <div className="kpi-cell"><div className="k">Commit</div><div className="v up">{window.RD.fmtMoneyShort(r.commit)}</div><div className="d dim">in fcst</div></div>
      <div className="kpi-cell"><div className="k">Best Case</div><div className="v fl">{window.RD.fmtMoneyShort(r.best)}</div><div className="d dim">upside</div></div>
      <div className={"kpi-cell" + (stalled > 5 ? " problem" : "")} data-hub-focus="stalled">
        <div className="k">Stalled <span className="problem-dot" style={{display: stalled > 0 ? "inline-block" : "none"}}></span></div>
        <div className={"v " + (stalled > 5 ? "dn" : "fl")}>{stalled}</div>
        <div className="d dim">risk &gt; 70</div>
      </div>
      <div className="kpi-cell" data-hub-focus="slipped-pipe"><div className="k">Slipped</div><div className="v dn">{r.slipped}</div><div className="d dim">from prior Q</div></div>
    </div>
  );
}

// ---------- filter chip row ----------
function DealsFilters({ filters, setFilters, search, setSearch, rowCount }) {
  const toggle = (k, v) =>
    setFilters(f => f[k] === v ? { ...f, [k]: undefined } : { ...f, [k]: v });
  const clearAll = () => { setFilters({}); setSearch(""); };
  const has = Object.values(filters).some(v => v) || !!search;
  return (
    <div className="chip-row">
      <input className="chip-search"
             style={{
               flex:"0 0 200px", padding:"4px 10px",
               background:"var(--panel-2)", border:"1px solid var(--hair-2)",
               color:"var(--text)", fontFamily:"inherit", fontSize:11, outline:"none"
             }}
             placeholder="/ search account, owner, id…"
             value={search}
             onChange={e => setSearch(e.target.value)}/>
      <span className="dim" style={{fontSize:10, marginLeft:4}}>{rowCount} rows</span>
      <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
      <Chip on={filters.openOnly} onClick={() => toggle("openOnly", true)}>OPEN</Chip>
      <Chip on={filters.thisQuarter} onClick={() => toggle("thisQuarter", true)}>THIS Q</Chip>
      <Chip on={filters.problem} onClick={() => toggle("problem", true)}>
        <span className="problem-dot" style={{width:5,height:5,marginRight:4}}></span>STALLED
      </Chip>
      <Chip on={filters.whales} onClick={() => toggle("whales", true)}>WHALES &gt;$500K</Chip>
      <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
      <Chip on={filters.forecast === "Commit"} onClick={() => toggle("forecast","Commit")}>COMMIT</Chip>
      <Chip on={filters.forecast === "Best Case"} onClick={() => toggle("forecast","Best Case")}>BEST</Chip>
      <Chip on={filters.forecast === "Pipeline"} onClick={() => toggle("forecast","Pipeline")}>PIPE</Chip>
      <span style={{flex:"0 0 1px", height:14, background:"var(--hair-2)", margin:"0 6px"}}></span>
      <DropdownChip label="Stage" value={filters.stage}
                    options={["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won","Closed Lost"]}
                    onChange={v => setFilters(f => ({ ...f, stage: v }))}/>
      <DropdownChip label="Segment" value={filters.segment}
                    options={["ENT","MM","SMB"]}
                    onChange={v => setFilters(f => ({ ...f, segment: v }))}/>
      <DropdownChip label="Region" value={filters.region}
                    options={["NAMER","EMEA","APAC","LATAM"]}
                    onChange={v => setFilters(f => ({ ...f, region: v }))}/>
      {has && <span className="chip" onClick={clearAll} style={{borderColor:"var(--red)", color:"var(--red)"}}>CLEAR ALL</span>}
    </div>
  );
}

function Chip({ on, onClick, children }) {
  return <span className={"chip" + (on ? " on" : "")} onClick={onClick}>{children}</span>;
}

function DropdownChip({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <span style={{position:"relative"}}>
      <span className={"chip" + (value ? " on" : "")} onClick={() => setOpen(o => !o)}>
        {label}{value ? ": " + value : ""} ▾
        {value && <span className="x" onClick={(e) => { e.stopPropagation(); onChange(undefined); }}>✕</span>}
      </span>
      {open && (
        <div style={{
          position:"absolute", top:"100%", left:0, marginTop:4, zIndex:10,
          background:"var(--panel)", border:"1px solid var(--hair-2)",
          minWidth:120
        }} onMouseLeave={() => setOpen(false)}>
          {options.map(o => (
            <div key={o} style={{
              padding:"5px 10px", cursor:"pointer",
              background: value === o ? "rgba(255,181,71,.1)" : "transparent",
              fontSize:11, color:"var(--text)"
            }}
            onClick={() => { onChange(o); setOpen(false); }}>{o}</div>
          ))}
        </div>
      )}
    </span>
  );
}

// ---------- bulk bar ----------
function BulkBar({ count, bulkAction, clear }) {
  return (
    <div style={{
      padding:"8px 14px",
      background:"rgba(255,181,71,.12)",
      borderBottom:"1px solid var(--accent)",
      display:"flex", alignItems:"center", gap:10,
      fontSize:11, fontWeight:700, letterSpacing:".06em"
    }}>
      <span className="amber">{count} SELECTED</span>
      <span className="dim">·</span>
      <span className="btn" onClick={() => bulkAction("advance")}>ADVANCE STAGE</span>
      <span className="btn" onClick={() => bulkAction("commit")}>SET COMMIT</span>
      <span className="btn" onClick={() => bulkAction("best")}>SET BEST</span>
      <span className="btn" onClick={() => bulkAction("pipeline")}>SET PIPE</span>
      <span className="btn primary" onClick={() => bulkAction("ai")}>ASK CLAUDE</span>
      <span style={{flex:1}}></span>
      <span className="btn danger" onClick={clear}>CLEAR</span>
    </div>
  );
}

// ---------- VIRTUALIZED GRID ----------
function DealsGrid({ columns, rows, sort, setSort, selected, toggleSel, applyEdit,
                    onColDragStart, onColDragOver, onColDrop, openDeal }) {
  const containerRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(800);

  const ROW_H = 26;
  const totalH = rows.length * ROW_H;
  const overscan = 8;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_H) - overscan);
  const endIdx = Math.min(rows.length, Math.ceil((scrollTop + viewportH) / ROW_H) + overscan);
  const visible = rows.slice(startIdx, endIdx);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight));
    ro.observe(el);
    setViewportH(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  const onSort = (col) => {
    if (!col.sortable) return;
    setSort(s => s.key === col.id ? { key: col.id, dir: s.dir === "asc" ? "desc" : "asc" } : { key: col.id, dir: "desc" });
  };

  const totalCols = columns.reduce((a, c) => a + c.width, 0);

  return (
    <div className="grid-wrap" ref={containerRef}
         style={{flex:1, overflow:"auto", position:"relative", minHeight:"50vh"}}
         onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      {/* sticky header */}
      <div className="grid-header" style={{
        position:"sticky", top:0, zIndex:3,
        display:"grid",
        gridTemplateColumns: columns.map(c => c.width + "px").join(" "),
        background:"var(--panel-2)",
        borderBottom:"1px solid var(--hair-2)",
        minWidth: totalCols
      }}>
        {columns.map(c => (
          <div key={c.id}
               className={"grid-th" + (sort.key === c.id ? (sort.dir === "asc" ? " sort-asc" : " sort-desc") : "")}
               draggable={c.id !== "sel"}
               onDragStart={() => onColDragStart(c.id)}
               onDragOver={(e) => onColDragOver(c.id, e)}
               onDrop={() => onColDrop(c.id)}
               onClick={() => onSort(c)}
               style={{
                 padding:"6px var(--row-pad-x)",
                 fontSize:9, textTransform:"uppercase",
                 letterSpacing:".12em", color:"var(--dim)", fontWeight:700,
                 cursor: c.sortable ? "pointer" : "default",
                 textAlign: c.align || "left",
                 borderRight:"1px solid var(--hair)",
                 userSelect:"none"
               }}>
            {c.label}
            {sort.key === c.id && <span className="amber"> {sort.dir === "asc" ? "▲" : "▼"}</span>}
          </div>
        ))}
      </div>

      <div style={{height:totalH, position:"relative", minWidth: totalCols}}>
        <div style={{position:"absolute", top:startIdx * ROW_H, left:0, right:0}}>
          {visible.map((r, i) => (
            <DealRow key={r.id}
                     deal={r}
                     columns={columns}
                     totalCols={totalCols}
                     selected={selected.has(r.id)}
                     toggleSel={() => toggleSel(r.id)}
                     applyEdit={applyEdit}
                     openDeal={openDeal}
                     inlineEdit={tweaks.featDealsInlineEdit !== false}/>
          ))}
        </div>
      </div>

      {rows.length === 0 && (
        <div style={{padding:30, textAlign:"center", color:"var(--dim)"}}>
          No deals match. Try clearing some filters.
        </div>
      )}
    </div>
  );
}

function DealRow({ deal, columns, totalCols, selected, toggleSel, applyEdit, openDeal, inlineEdit = true }) {
  const [editing, setEditing] = useState(null); // colId being edited
  const riskMin = window.getScoringConfig ? window.getScoringConfig().dealRisk.problemMin : 70;
  const isProblem = deal.riskScore >= riskMin && !deal.stage.startsWith("Closed");

  const cellOf = (col) => {
    switch (col.id) {
      case "sel": return (
        <input type="checkbox" checked={selected}
               onClick={e => e.stopPropagation()}
               onChange={toggleSel}
               style={{accentColor:"var(--accent)"}}/>
      );
      case "risk": return <RiskCell score={deal.riskScore}/>;
      case "id": return <span className="dim mono-num" style={{fontSize:10}}>{deal.id}</span>;
      case "account": return (
        <span style={{fontWeight:600}}>
          {isProblem && <span className="problem-dot"></span>}
          {deal.account}
        </span>
      );
      case "stage":
        return editing === "stage" ? (
          <select autoFocus value={deal.stage}
                  onClick={e => e.stopPropagation()}
                  onBlur={() => setEditing(null)}
                  onChange={e => { applyEdit(deal.id, "stage", e.target.value); setEditing(null); }}
                  style={editorStyle}>
            {window.RD.STAGES.map(s => <option key={s}>{s}</option>)}
          </select>
        ) : <StageTag stage={deal.stage}/>;
      case "forecast":
        return editing === "forecast" ? (
          <select autoFocus value={deal.forecast}
                  onClick={e => e.stopPropagation()}
                  onBlur={() => setEditing(null)}
                  onChange={e => { applyEdit(deal.id, "forecast", e.target.value); setEditing(null); }}
                  style={editorStyle}>
            {window.RD.FORECAST_CAT.map(s => <option key={s}>{s}</option>)}
          </select>
        ) : <FcstTag f={deal.forecast}/>;
      case "amount":
        return editing === "amount" ? (
          <input autoFocus type="number" defaultValue={deal.amount}
                 onClick={e => e.stopPropagation()}
                 onBlur={e => { applyEdit(deal.id, "amount", +e.target.value); setEditing(null); }}
                 onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") setEditing(null); }}
                 style={{...editorStyle, textAlign:"right"}}/>
        ) : <span className="mono-num">{window.RD.fmtMoney(deal.amount)}</span>;
      case "probability": return <span className="mono-num dim">{Math.round(deal.probability * 100)}%</span>;
      case "weighted": return <span className="mono-num">{window.RD.fmtMoney(deal.weighted)}</span>;
      case "closeDate":
        return editing === "closeDate" ? (
          <input autoFocus type="date" defaultValue={deal.closeDate}
                 onClick={e => e.stopPropagation()}
                 onBlur={e => { applyEdit(deal.id, "closeDate", e.target.value); setEditing(null); }}
                 onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") setEditing(null); }}
                 style={editorStyle}/>
        ) : (
          <span className={deal.closeOffset >= 0 && deal.closeOffset < 14 && !deal.stage.startsWith("Closed") ? "fl mono-num" : "mono-num"}>
            {deal.closeDate}
          </span>
        );
      case "owner": {
        const label = window.RD.maskRepName && deal.ownerId
          ? window.RD.maskRepName(window.RD.findRep(deal.ownerId) || { id: deal.ownerId, name: deal.owner, pod: "" })
          : deal.owner;
        return <span style={{fontSize:10}}>{label}</span>;
      }
      case "segment": return <span className="dim" style={{fontSize:10}}>{deal.segment}</span>;
      case "region": return <span className="dim" style={{fontSize:10}}>{deal.region}</span>;
      case "stageAge":
        return <span className={deal.stageAge > 35 ? "fl mono-num" : "dim mono-num"}>{deal.stageAge}d</span>;
      case "lastActivity":
        return <span className={deal.lastActivity > 14 ? "fl mono-num" : "dim mono-num"}>{deal.lastActivity}d</span>;
      case "competitor": return <span className="dim" style={{fontSize:10}}>{deal.competitor || "—"}</span>;
      case "nextStep":
        return editing === "nextStep" ? (
          <input autoFocus defaultValue={deal.nextStep}
                 onClick={e => e.stopPropagation()}
                 onBlur={e => { applyEdit(deal.id, "nextStep", e.target.value); setEditing(null); }}
                 onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") setEditing(null); }}
                 style={editorStyle}/>
        ) : <span className="muted" style={{fontSize:10}}>{deal.nextStep}</span>;
      default: return null;
    }
  };

  return (
    <div className={"grid-row" + (selected ? " row-sel" : "") + (isProblem ? " row-problem" : "")}
         style={{
           display:"grid",
           gridTemplateColumns: columns.map(c => c.width + "px").join(" "),
           minWidth: totalCols,
           borderBottom:"1px solid var(--hair)",
           cursor:"pointer",
           background: selected ? "rgba(125,211,252,.10)" : isProblem ? "rgba(255,107,107,.04)" : "transparent",
           height:26
         }}
         onClick={() => openDeal(deal.id)}>
      {columns.map(col => (
        <div key={col.id}
             onDoubleClick={(e) => { if (inlineEdit && col.editable) { e.stopPropagation(); setEditing(col.id); } }}
             style={{
               padding:"4px var(--row-pad-x)",
               fontSize:11,
               overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
               display:"flex", alignItems:"center",
               justifyContent: col.align === "right" ? "flex-end" : col.align === "center" ? "center" : "flex-start",
               borderRight:"1px solid var(--hair)",
               borderBottom: inlineEdit && col.editable ? "1px dotted rgba(125,211,252,.18)" : undefined
             }}>
          {cellOf(col)}
        </div>
      ))}
    </div>
  );
}

const editorStyle = {
  background:"var(--panel-2)", color:"var(--text)",
  border:"1px solid var(--accent)", padding:"2px 6px",
  fontFamily:"inherit", fontSize:11, width:"100%", outline:"none"
};

Object.assign(window, { DealsPage, StageTag, FcstTag, RiskCell, Chip });
