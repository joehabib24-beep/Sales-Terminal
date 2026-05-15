/* =========================================================================
   DRILLDOWNS — every rollup number, every chart segment, every KPI cell
   opens a contextual list of the underlying data.

   USAGE:
     openDrill(spec)             // pass an inline spec
     openDrill({preset:"openPipe"})  // pull a pre-built spec from DRILLS
     <DrillTrigger spec={...}>$48.2M</DrillTrigger>   // wrap any number
     <KpiCell drill={...}>...</KpiCell>               // tagged KPI cell

   SPEC SHAPE:
     {
       title, sub, totalLabel, totalValue(rows),
       columns:[...], rows:()=>[...], render:(r)=>[cells],
       rowKey:(r)=>id, open:(r, openPopout)=>...
     }
   ========================================================================= */

const { useState: useStateD, useMemo: useMemoD } = React;

// ---- generic Drill popout ----------------------------------------------
function DrillPopout({ spec, drill }) {
  const { openPopout } = useApp();
  // Resolve preset by name
  const def = useMemoD(() => {
    if (spec) return spec;
    if (drill && window.DRILLS && window.DRILLS[drill]) return window.DRILLS[drill]();
    return null;
  }, [spec, drill]);

  const [sort, setSort] = useStateD({ col: null, dir: "desc" });
  const [search, setSearch] = useStateD("");

  if (!def) return <div style={{padding:30}}>Unknown drill</div>;

  let rows = def.rows();
  if (search) {
    const s = search.toLowerCase();
    rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(s));
  }
  if (sort.col != null && def.sortable !== false) {
    rows = [...rows].sort((a, b) => {
      const va = def.sortValue ? def.sortValue(a, sort.col) : (def.render(a)[sort.col]?.props?.children || def.render(a)[sort.col]);
      const vb = def.sortValue ? def.sortValue(b, sort.col) : (def.render(b)[sort.col]?.props?.children || def.render(b)[sort.col]);
      const sign = sort.dir === "asc" ? 1 : -1;
      if (typeof va === "number") return (va - vb) * sign;
      return ("" + va).localeCompare("" + vb) * sign;
    });
  }

  const csv = () => {
    const lines = [def.columns.join(",")];
    rows.forEach(r => {
      const cells = def.render(r).map(c => {
        if (c == null) return "";
        if (typeof c === "string" || typeof c === "number") return ("" + c).replace(/,/g, " ");
        // try to extract text content of element
        return (c?.props?.children + "").replace(/,/g, " ").replace(/<[^>]*>/g, "");
      });
      lines.push(cells.join(","));
    });
    const blob = new Blob([lines.join("\n")], {type:"text/csv"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = (def.title || "drill").replace(/[^a-z0-9]+/gi,"-").toLowerCase() + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const isProblem = !!def.problem;
  return (
    <div className="deal-pop">
      <div className={"deal-pop-banner" + (isProblem ? " problem" : "")}>
        <div style={{flex:1, minWidth:0}}>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:6}}>
            {isProblem && <span className="problem-dot"></span>}
            <span className="dim" style={{fontSize:10, letterSpacing:".14em", fontWeight:700}}>DRILL · {def.kind || "DATA"}</span>
            <span className="tag b">{rows.length} ROWS</span>
            {def.filters && def.filters.map((f, i) => (
              <span key={i} className="tag" style={{background:"var(--panel-2)", color:"var(--muted)"}}>{f}</span>
            ))}
          </div>
          <div style={{fontSize:22, fontWeight:800, fontFamily:"Inter, sans-serif"}}>{def.title}</div>
          <div className="muted" style={{fontSize:11, marginTop:4}}>{def.sub}</div>
        </div>
        <div style={{textAlign:"right", display:"flex", flexDirection:"column", gap:4, alignItems:"flex-end"}}>
          {def.totalLabel && (
            <>
              <div className="dim" style={{fontSize:10, letterSpacing:".1em"}}>{def.totalLabel.toUpperCase()}</div>
              <div className={"mono-num " + (isProblem ? "dn" : "")} style={{fontSize:24, fontWeight:800}}>{def.totalValue(rows)}</div>
            </>
          )}
        </div>
      </div>

      <div style={{padding:"6px 14px", display:"flex", gap:8, alignItems:"center",
                   background:"var(--panel-2)", borderBottom:"1px solid var(--hair-2)"}}>
        <input className="chip-search"
               style={{flex:"0 0 220px", padding:"4px 10px", background:"var(--panel)",
                       border:"1px solid var(--hair-2)", color:"var(--text)",
                       fontFamily:"inherit", fontSize:11, outline:"none"}}
               placeholder="/ filter rows…"
               value={search}
               onChange={e => setSearch(e.target.value)}/>
        <span className="dim" style={{fontSize:10}}>{rows.length} of {def.rows().length}</span>
        <span style={{flex:1}}></span>
        {def.actions && def.actions.map((a, i) => (
          <span key={i} className="btn" onClick={() => a.run(rows)}>{a.label}</span>
        ))}
        <span className="btn" onClick={csv}>↓ CSV</span>
      </div>

      <div style={{flex:1, minHeight:0, overflow:"auto"}}>
        {rows.length === 0 && (
          <div style={{padding:40, textAlign:"center", color:"var(--dim)", fontSize:12}}>
            No rows match — try clearing the filter.
          </div>
        )}
        {rows.length > 0 && (
          <table className="dpop-table" style={{width:"100%", borderCollapse:"collapse"}}>
            <thead>
              <tr>
                {def.columns.map((c, i) => (
                  <th key={c}
                      onClick={() => def.sortable !== false && setSort(s => s.col === i ? {col:i, dir: s.dir === "asc" ? "desc" : "asc"} : {col:i, dir:"desc"})}
                      style={{
                        textAlign: i === 0 ? "left" : i >= def.columns.length - 2 ? "right" : "left",
                        padding:"10px 14px",
                        fontSize:9, letterSpacing:".14em", color: sort.col === i ? "var(--accent)" : "var(--dim)",
                        textTransform:"uppercase", fontWeight:700,
                        cursor: def.sortable !== false ? "pointer" : "default",
                        borderBottom:"1px solid var(--hair-2)",
                        background:"var(--panel-2)",
                        position:"sticky", top:0, zIndex:1
                      }}>
                    {c}
                    {sort.col === i && <span> {sort.dir === "asc" ? "▲" : "▼"}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const cells = def.render(r);
                return (
                  <tr key={def.rowKey(r)}
                      onClick={() => def.open && def.open(r, openPopout)}
                      style={{cursor: def.open ? "pointer" : "default", borderBottom:"1px solid var(--hair)"}}
                      className="dpop-row">
                    {cells.map((cell, i) => (
                      <td key={i} style={{
                        padding:"8px 14px",
                        fontSize:11,
                        textAlign: i === 0 ? "left" : i >= def.columns.length - 2 ? "right" : "left"
                      }}>{cell}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {def.foot && (
        <div style={{padding:"10px 14px", background:"var(--panel-2)",
                     borderTop:"1px solid var(--hair-2)", fontSize:11, color:"var(--muted)"}}>
          {def.foot(rows)}
        </div>
      )}
    </div>
  );
}

// ---- shorthand cell renderers ------------------------------------------
const C = {
  acct: (d) => <b>{d.account}</b>,
  stage: (d) => <window.StageTag stage={d.stage}/>,
  fcst: (d) => <window.FcstTag f={d.forecast}/>,
  amt: (d) => <span className="mono-num">{window.RD.fmtMoney(d.amount)}</span>,
  amtShort: (n) => <span className="mono-num">{window.RD.fmtMoneyShort(n)}</span>,
  risk: (d) => <window.RiskCell score={d.riskScore}/>,
  date: (d) => <span className="dim mono-num">{d.closeDate}</span>,
  owner: (d) => <span style={{fontSize:10}}>{d.owner}</span>,
  segReg: (d) => <span className="dim" style={{fontSize:10}}>{d.segment} · {d.region}</span>,
  prob: (d) => <span className="dim mono-num">{Math.round(d.probability*100)}%</span>,
};

// ---- DRILLS REGISTRY ---------------------------------------------------
window.DRILLS = {
  openPipe: () => ({
    kind: "PIPE",
    title: "Open Pipeline",
    sub: "all open deals across stages",
    totalLabel: "Open pipe",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Seg/Region","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.segReg(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    sortValue: (d, col) => [d.account, d.stage, d.owner, d.region, d.closeDate, d.amount, d.riskScore][col],
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  weightedPipe: () => ({
    kind: "PIPE",
    title: "Weighted Pipeline",
    sub: "amount × stage probability",
    totalLabel: "Weighted",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount*d.probability, 0)),
    columns: ["Account","Stage","Prob","Amount","Weighted","Owner","Close"],
    rows: () => window.RD.DEALS.filter(d => !d.stage.startsWith("Closed")).sort((a,b) => (b.amount*b.probability) - (a.amount*a.probability)),
    render: d => [C.acct(d), C.stage(d), C.prob(d), C.amt(d), C.amtShort(d.amount*d.probability), C.owner(d), C.date(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  commitDeals: () => ({
    kind: "FCST",
    title: "Forecast Commit",
    sub: "deals called as Commit by reps",
    totalLabel: "Commit $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.forecast === "Commit" && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  bestCase: () => ({
    kind: "FCST",
    title: "Forecast Best Case",
    sub: "upside deals beyond Commit",
    totalLabel: "Best case $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.forecast === "Best Case" && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  pipelineFcst: () => ({
    kind: "FCST",
    title: "Forecast Pipeline",
    sub: "open opportunities not yet in Best/Commit",
    totalLabel: "Pipe $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.forecast === "Pipeline" && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  wonQ: () => ({
    kind: "WON",
    title: "Closed Won · Quarter",
    sub: "deals booked this quarter",
    totalLabel: "Booked",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Owner","Close","Amount","Competitor"],
    rows: () => window.RD.DEALS.filter(d => d.stage === "Closed Won").sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.owner(d), C.date(d), C.amt(d), <span className="dim" key="c">{d.competitor||"—"}</span>],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  lostQ: () => ({
    kind: "LOST",
    title: "Closed Lost · Quarter",
    sub: "deals lost — for win/loss debrief",
    totalLabel: "Lost $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    problem: true,
    columns: ["Account","Owner","Close","Amount","Lost To"],
    rows: () => window.RD.DEALS.filter(d => d.stage === "Closed Lost").sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.owner(d), C.date(d), C.amt(d), <span className="dim" key="c">{d.competitor||"no decision"}</span>],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  byStage: (stage) => ({
    kind: "STAGE",
    title: stage,
    sub: "deals currently in " + stage,
    filters: [stage],
    totalLabel: stage + " $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Owner","Stage Age","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.stage === stage).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.owner(d), <span key="sa" className={d.stageAge>35?"fl mono-num":"dim mono-num"}>{d.stageAge}d</span>, C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  byForecast: (cat) => ({
    kind: "FCST",
    title: cat,
    sub: "deals categorized as " + cat,
    filters: [cat],
    totalLabel: cat + " $",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.forecast === cat && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  byRep: (repId) => {
    const rep = window.RD.findRep(repId);
    return {
      kind: "REP",
      title: rep ? rep.name + " · Deals" : "Rep",
      sub: rep ? rep.pod + " · att " + Math.round(rep.attainmentQ*100) + "%" : "",
      totalLabel: "Total amt",
      totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
      columns: ["Account","Stage","Fcst","Close","Amount","Risk"],
      rows: () => window.RD.dealsForRep(repId).sort((a,b) => b.amount - a.amount),
      render: d => [C.acct(d), C.stage(d), C.fcst(d), C.date(d), C.amt(d), C.risk(d)],
      rowKey: d => d.id,
      open: (d, p) => p({kind:"deal", id:d.id}),
    };
  },

  bySegRegion: (seg, reg) => ({
    kind: "BOOK",
    title: seg + " · " + reg,
    sub: "accounts in segment × region",
    filters: [seg, reg],
    totalLabel: "ARR",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,a) => s+a.arr, 0)),
    columns: ["Account","Health","ARR","Tenure","Last Touch","Products"],
    rows: () => window.RD.ACCOUNTS.filter(a => a.segment === seg && a.region === reg).sort((a,b) => b.arr - a.arr),
    render: a => [
      <b key="n">{a.name}</b>,
      <span key="h" className={"health-pill " + a.health}></span>,
      C.amtShort(a.arr),
      <span key="t">{a.tenure}y</span>,
      <span key="lt" className={a.lastTouch > 21 ? "fl" : "dim"}>{a.lastTouch}d</span>,
      <span key="p">{a.productCount}</span>
    ],
    rowKey: a => a.id,
    open: (a, p) => p({kind:"account", id:a.id}),
  }),

  whales: () => ({
    kind: "PIPE",
    title: "Whale Deals · ≥ $500K",
    sub: "largest open opportunities",
    totalLabel: "Whale pipe",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.amount >= 500000 && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  thisQuarter: () => ({
    kind: "PIPE",
    title: "Closing This Quarter",
    sub: "deals with close date in next 60 days",
    totalLabel: "In-Q pipe",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Fcst","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.closeOffset >= 0 && d.closeOffset <= 60 && !d.stage.startsWith("Closed")).sort((a,b) => a.closeOffset - b.closeOffset),
    render: d => [C.acct(d), C.stage(d), C.fcst(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  closingThisWeek: () => ({
    kind: "URGENT",
    title: "Closing This Week",
    sub: "close date within 7 days · open",
    problem: true,
    totalLabel: "$ at stake",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Fcst","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && !d.stage.startsWith("Closed")).sort((a,b) => a.closeOffset - b.closeOffset),
    render: d => [C.acct(d), C.stage(d), C.fcst(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  topReps: () => ({
    kind: "REPS",
    title: "All Reps · Attainment",
    sub: window.RD.REPS.length + " sellers, sorted by Q attainment",
    columns: ["Rep","Pod","Tenure","Quota","Closed","Attainment","Cov","Win Rate"],
    rows: () => [...window.RD.REPS].sort((a,b) => b.attainmentQ - a.attainmentQ),
    render: r => [
      <b key="n">{r.name}</b>,
      <span key="p" className="dim" style={{fontSize:10}}>{r.pod}</span>,
      <span key="t">{r.tenure}y{!r.ramped && <span className="tag w" style={{marginLeft:4, fontSize:8}}>RAMP</span>}</span>,
      C.amtShort(r.quotaQ),
      C.amtShort(r.closedQ),
      <span key="a" className={"mono-num " + (r.attainmentQ >= 1 ? "up" : r.attainmentQ >= 0.55 ? "fl" : "dn")}>{Math.round(r.attainmentQ*100)}%</span>,
      <span key="c" className={r.pipelineCoverage > 3 ? "up mono-num" : "fl mono-num"}>{r.pipelineCoverage}×</span>,
      <span key="w" className="mono-num">{Math.round(r.winRate*100)}%</span>
    ],
    rowKey: r => r.id,
    open: (r, p) => p({kind:"rep", id:r.id}),
  }),

  // Renewals slices
  renewalsAll: () => ({
    kind: "RNW",
    title: "Open Renewals",
    sub: "all upcoming renewals · sorted by churn signal",
    totalLabel: "ARR up",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,r) => s+r.arr, 0)),
    columns: ["Account","CSM","Renewal","ARR","Churn Sig","Status"],
    rows: () => window.RD.RENEWALS.filter(r => r.status !== "Closed").sort((a,b) => b.churnSig - a.churnSig),
    render: r => [
      <b key="a">{r.account}</b>,
      <span key="c">{r.csm}</span>,
      <span key="d" className="dim mono-num">{r.renewalDate}</span>,
      C.amtShort(r.arr),
      <span key="s" className={"mono-num " + (r.churnSig > 65 ? "dn" : r.churnSig > 30 ? "fl" : "up")}>{r.churnSig}</span>,
      <span key="st" className={"tag " + (r.status === "At Risk" ? "c" : r.status === "Watch" ? "w" : "n")}>{r.status}</span>
    ],
    rowKey: r => r.id,
    open: (r, p) => p({kind:"renewal", id:r.id}),
  }),

  arrAtRisk: () => ({
    kind: "RNW",
    title: "ARR At Risk",
    sub: "churn signal > 65 · open renewals",
    problem: true,
    totalLabel: "ARR exposure",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,r) => s+r.arr, 0)),
    columns: ["Account","CSM","Renewal","ARR","Churn Sig","Flags"],
    rows: () => window.RD.RENEWALS.filter(r => r.churnSig > 65 && r.status !== "Closed").sort((a,b) => b.arr - a.arr),
    render: r => [
      <b key="a">{r.account}</b>,
      <span key="c">{r.csm}</span>,
      <span key="d" className="dim mono-num">{r.renewalDate}</span>,
      C.amtShort(r.arr),
      <span key="s" className="mono-num dn"><span className="problem-dot"></span>{r.churnSig}</span>,
      <span key="f" className="muted" style={{fontSize:10}}>{r.flags.slice(0,2).join(" · ")}</span>
    ],
    rowKey: r => r.id,
    open: (r, p) => p({kind:"renewal", id:r.id}),
  }),

  campaignsActive: () => ({
    kind: "CMP",
    title: "Active Campaigns",
    sub: "running demand sources · sorted by pipe ratio",
    totalLabel: "Total spend",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,c) => s+c.spend, 0)),
    columns: ["Campaign","Type","Spend","Pipe","Won","Ratio","CAC"],
    rows: () => window.RD.CAMPAIGNS.filter(c => c.status === "Active").sort((a,b) => b.pipelineRatio - a.pipelineRatio),
    render: c => [
      <b key="n">{c.name}</b>,
      <span key="t" className="dim">{c.type}</span>,
      C.amtShort(c.spend),
      C.amtShort(c.oppsAmt),
      <span key="w" className="mono-num up">{window.RD.fmtMoneyShort(c.wonAmt)}</span>,
      <span key="r" className={"mono-num " + (c.pipelineRatio >= 5 ? "up" : c.pipelineRatio >= 3 ? "fl" : "dn")}>{c.pipelineRatio}×</span>,
      C.amtShort(c.cac)
    ],
    rowKey: c => c.id,
    open: (c, p) => p({kind:"campaign", id:c.id}),
  }),

  stalled: () => ({
    kind: "RISK",
    title: "Stalled Deals",
    sub: "risk score > 70 · open",
    problem: true,
    totalLabel: "$ stalled",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Stage Age","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.riskScore > 70 && !d.stage.startsWith("Closed")).sort((a,b) => b.riskScore - a.riskScore),
    render: d => [C.acct(d), C.stage(d), C.owner(d), <span key="sa" className="fl mono-num">{d.stageAge}d</span>, C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  slipped: () => ({
    kind: "RISK",
    title: "Slipped From Prior Q",
    sub: "open · pushed at least once",
    problem: true,
    totalLabel: "$ slipped",
    totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
    columns: ["Account","Stage","Owner","Close","Amount","Risk"],
    rows: () => window.RD.DEALS.filter(d => d.slippedQ && !d.stage.startsWith("Closed")).sort((a,b) => b.amount - a.amount),
    render: d => [C.acct(d), C.stage(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
    rowKey: d => d.id,
    open: (d, p) => p({kind:"deal", id:d.id}),
  }),

  byCohort: (dim, key, stageFilter) => {
    const getKey = {
      segment:  d => d.segment,
      region:   d => d.region,
      vertical: d => d.vertical,
      campaign: d => d.campaign,
      owner:    d => d.pod
    }[dim] || (d => d.segment);
    const deals = window.RD.DEALS.filter(d => getKey(d) === key);
    const filtered = stageFilter
      ? (stageFilter === "Won" ? deals.filter(d => d.stage === "Closed Won")
        : stageFilter === "Lost" ? deals.filter(d => d.stage === "Closed Lost")
        : deals.filter(d => d.stage === stageFilter))
      : deals;
    return {
      kind: "COHORT",
      title: key + (stageFilter ? " · " + stageFilter : ""),
      sub: dim + " cohort" + (stageFilter ? " · filtered to " + stageFilter : ""),
      filters: [key, stageFilter].filter(Boolean),
      totalLabel: "Cohort $",
      totalValue: rows => window.RD.fmtMoneyShort(rows.reduce((s,d) => s+d.amount, 0)),
      columns: ["Account","Stage","Fcst","Owner","Close","Amount","Risk"],
      rows: () => filtered.sort((a,b) => b.amount - a.amount),
      render: d => [C.acct(d), C.stage(d), C.fcst(d), C.owner(d), C.date(d), C.amt(d), C.risk(d)],
      rowKey: d => d.id,
      open: (d, p) => p({kind:"deal", id:d.id}),
    };
  },
};

// ---- KPI wrapper with drill-down hint ----------------------------------
function KpiCell({ k, v, d, drill, problem, children, vClassName }) {
  const { openPopout, tweaks } = useApp();
  const canDrill = drill && tweaks.featDrillEverywhere !== false;
  const drillTitle = tweaks.featExplainDrillHints !== false ? "Click to see the deals and records behind this number" : "click → drill";
  const click = canDrill ? () => openPopout({ kind: "drill", ...(typeof drill === "string" ? { preset: drill } : { spec: drill }) }) : undefined;
  return (
    <div className={"kpi-cell" + (problem ? " problem" : "") + (canDrill ? " kpi-drill" : "")}
         onClick={click}
         title={canDrill ? drillTitle : undefined}>
      <div className="k">{k} {problem && <span className="problem-dot"></span>} {canDrill && <span className="kpi-drill-chev">↗</span>}</div>
      <div className={"v " + (vClassName||"")}>{v}</div>
      {d && <div className="d dim">{d}</div>}
      {children}
    </div>
  );
}

// ---- inline drill trigger for arbitrary numbers ------------------------
function DrillTrigger({ spec, preset, children, className }) {
  const { openPopout, tweaks } = useApp();
  if (tweaks.featDrillEverywhere === false) return <span className={className}>{children}</span>;
  return (
    <span className={"drill-link " + (className||"")}
          onClick={(e) => { e.stopPropagation(); openPopout({ kind:"drill", ...(preset ? {preset} : {spec}) }); }}>
      {children}<span className="drill-link-chev">↗</span>
    </span>
  );
}

Object.assign(window, { DrillPopout, KpiCell, DrillTrigger });
