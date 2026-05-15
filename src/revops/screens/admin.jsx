/* =========================================================================
   ADMIN — Analytics Drivers / Field Dictionary
   For every screen, document the fields, their source, and how they're computed.
   Smoke-test feasibility flags: EASY / MED / HARD / TOO-GOOD-TO-BE-TRUE
   ========================================================================= */

const { useState: useStateAd, useMemo: useMemoAd } = React;

// FEASIBILITY LEGEND
// easy  — direct CRM field or simple aggregation
// med   — multi-system join (CRM + Marketing + Activity) or moderate calc
// hard  — requires ML scoring, NLP on call transcripts, or external enrichment
// smoke — too-good-to-be-true: requires data most orgs don't have / can't get clean

// FIELD DICTIONARY by tab
const FIELDS = {
  "DASH (Overview)": [
    { name: "Open Pipe $", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Opportunity.Amount) WHERE StageName NOT LIKE 'Closed%'", notes: "Standard CRM rollup." },
    { name: "Commit $", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Opportunity.Amount) WHERE ForecastCategory = 'Commit'", notes: "Requires forecast category to be maintained." },
    { name: "Best Case $", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Opportunity.Amount) WHERE ForecastCategory = 'Best Case'" },
    { name: "Weighted Pipe $", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Amount × StageDefaultProbability)", notes: "Stage probabilities must be defined." },
    { name: "Pipe Coverage", type: "ratio", source: "calc", feas: "easy", lineage: "OpenPipe / QuotaTarget" },
    { name: "Win Rate", type: "percent", source: "calc", feas: "easy", lineage: "COUNT(Won) / COUNT(Won + Lost) over horizon" },
    { name: "Avg Cycle Days", type: "number", source: "calc", feas: "easy", lineage: "AVG(CloseDate − CreatedDate) for Closed Won" },
    { name: "Avg Deal Size", type: "currency", source: "calc", feas: "easy", lineage: "AVG(Amount) for Closed Won" },
    { name: "Bookings Pace · On-Pace", type: "currency", source: "calc", feas: "easy", lineage: "Target × (DaysElapsed / QuarterDays)" },
    { name: "Bookings Pace · $/day needed", type: "currency", source: "calc", feas: "easy", lineage: "(Target − Booked) / DaysRemaining" },
    { name: "Pipeline Focus Coverage", type: "percent", source: "calc", feas: "med", lineage: "ΣStageDeals × MatureFraction(stage, horizon) × StageConversion / TargetQ", notes: "Requires stable cycle-time assumptions per stage." },
    { name: "Stage Cycle Time", type: "number", source: "calc", feas: "med", lineage: "Per-stage AVG(time from stage entry to Closed Won)", notes: "Needs stage-history tracking enabled in CRM." },
    { name: "Problem Zone Count", type: "number", source: "calc", feas: "easy", lineage: "Stalled + Slipped + Churn-risk + Cold reps + Low-ROI campaigns" }
  ],
  "WAR ROOM": [
    { name: "War Room Score", type: "number", source: "calc", feas: "med", lineage: "(RiskScore + 30) × log10(Amount + 1) + StageAge × 5" },
    { name: "Stakeholder list", type: "object", source: "crm", feas: "med", lineage: "Opportunity Contact Roles + Activities people involved", notes: "Coverage depends on rep hygiene." },
    { name: "Stakeholder sentiment", type: "enum", source: "activity", feas: "hard", lineage: "NLP on call transcripts (Gong/Chorus) + email tone analysis", notes: "Needs revenue intelligence integration." },
    { name: "Activity heatmap (21d)", type: "array", source: "activity", feas: "med", lineage: "Daily count of all Activity records WHERE OppId = X" },
    { name: "Peer benchmark", type: "calc", source: "calc", feas: "med", lineage: "AVG(cycle, asp) for ClosedWon with same Segment", notes: "Sample size matters — minimum 12 won." },
    { name: "AI Recommended Play", type: "text", source: "calc", feas: "hard", lineage: "Heuristic decision tree on risk/age/multithread/competitor, or LLM with deal context" }
  ],
  "MARKETING": [
    { name: "Leads", type: "number", source: "marketing", feas: "easy", lineage: "COUNT(Lead) WHERE CreatedDate IN horizon" },
    { name: "MQLs", type: "number", source: "marketing", feas: "easy", lineage: "COUNT(Lead) WHERE MQLDate IN horizon" },
    { name: "SQLs", type: "number", source: "marketing", feas: "easy", lineage: "COUNT(Lead) WHERE Status = 'SAL+' OR converted to Opp" },
    { name: "MQL→SQL conversion", type: "percent", source: "calc", feas: "easy", lineage: "SQLs / MQLs over same cohort" },
    { name: "ICP Fit %", type: "percent", source: "calc", feas: "med", lineage: "Custom ICP score on Lead based on firmographics", notes: "Needs Clearbit/ZoomInfo-style enrichment." },
    { name: "CPL", type: "currency", source: "calc", feas: "med", lineage: "Spend / Leads", notes: "Spend attribution can be fuzzy across paid/organic." },
    { name: "$ Sourced (campaign-influenced)", type: "currency", source: "calc", feas: "med", lineage: "SUM(Opp.Amount) WHERE PrimaryCampaignId IN", notes: "Requires multi-touch attribution model." },
    { name: "Marketing CAC", type: "currency", source: "calc", feas: "med", lineage: "MarketingSpend / NewLogoCount" },
    { name: "Inbound vs Outbound split", type: "ratio", source: "marketing", feas: "med", lineage: "Categorize leads by source channel" },
    { name: "Top converting personas (SQL)", type: "object", source: "marketing", feas: "med", lineage: "GROUP BY Contact.Title (normalized) → SQL count", notes: "Title normalization is the hard part." },
    { name: "Channel mix per campaign", type: "object", source: "marketing", feas: "smoke", lineage: "Per-campaign channel distribution", notes: "Most campaigns aren't tagged at this granularity." }
  ],
  "CAMPAIGNS": [
    { name: "Spend", type: "currency", source: "finance", feas: "med", lineage: "Marketing Ops budget system or campaign cost field" },
    { name: "Pipeline Ratio", type: "ratio", source: "calc", feas: "med", lineage: "Sourced Pipeline / Spend" },
    { name: "Pipe sourced $", type: "currency", source: "calc", feas: "med", lineage: "SUM(Opp.Amount WHERE PrimaryCampaignId)" },
    { name: "Won $", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Won Opp WHERE PrimaryCampaignId)" },
    { name: "CAC by campaign", type: "currency", source: "calc", feas: "med", lineage: "Spend / WonLogos · attribution model dependent" },
    { name: "Sourced deals list", type: "table", source: "crm", feas: "easy", lineage: "Opportunity WHERE PrimaryCampaignId" }
  ],
  "ACTIVITY": [
    { name: "Email volume per rep", type: "number", source: "activity", feas: "easy", lineage: "COUNT(Email) WHERE OwnerId · horizon", notes: "Outlook/Gmail sync required." },
    { name: "Email reply rate", type: "percent", source: "activity", feas: "med", lineage: "Replies / Sent · need thread tracking", notes: "Outreach/Salesloft makes this reliable." },
    { name: "Call volume", type: "number", source: "activity", feas: "easy", lineage: "COUNT(Call) WHERE OwnerId · horizon" },
    { name: "Call connect rate", type: "percent", source: "activity", feas: "med", lineage: "Connected / Attempted · dialer dependent" },
    { name: "Meeting held rate", type: "percent", source: "activity", feas: "easy", lineage: "Held / Scheduled · calendar sync" },
    { name: "Social touches", type: "number", source: "activity", feas: "hard", lineage: "LinkedIn Sales Navigator activity export", notes: "Most orgs don't capture this cleanly." },
    { name: "Flow / Sequence usage", type: "number", source: "activity", feas: "med", lineage: "Outreach/Salesloft sequence enrollment & completion" },
    { name: "Overdue steps", type: "number", source: "activity", feas: "med", lineage: "Sequence tasks past due-date" },
    { name: "Activity flags / recommendations", type: "text", source: "calc", feas: "hard", lineage: "Rules engine on volume×conversion ratios", notes: "Or LLM-generated coaching plays." }
  ],
  "LIFECYCLE": [
    { name: "Stage-to-stage conversion", type: "percent", source: "calc", feas: "easy", lineage: "COUNT(reached stage N+1) / COUNT(reached stage N)" },
    { name: "Stage velocity (days)", type: "number", source: "calc", feas: "med", lineage: "AVG(stage exit − stage entry)" },
    { name: "Forecast accuracy", type: "percent", source: "calc", feas: "med", lineage: "Actual / Called at Q-start", notes: "Need historical forecast snapshots." },
    { name: "GRR / NRR", type: "percent", source: "finance", feas: "med", lineage: "Renewed ARR / Up-for-renewal ARR (GRR); + expansion / churn for NRR" },
    { name: "End-to-end yield", type: "percent", source: "calc", feas: "easy", lineage: "WonDeals / MQLs · same cohort" }
  ],
  "DEALS": [
    { name: "Risk Score", type: "number", source: "calc", feas: "hard", lineage: "Composite: stage age + risk factors + close-date proximity + activity recency", notes: "Models like Clari/Aviso do this — internal versions need a year of training data." },
    { name: "Stage Age (days)", type: "number", source: "calc", feas: "med", lineage: "Today − StageEntryDate", notes: "Requires stage-history tracking." },
    { name: "Multi-thread count", type: "number", source: "crm", feas: "easy", lineage: "COUNT(OpportunityContactRole)" },
    { name: "AI Deal Score · 7 factors", type: "number", source: "calc", feas: "med", lineage: "Weighted: rep history × vertical fit × ICP × source × engagement × risk-signal × stage prob" },
    { name: "AI Valuation vs Rep $", type: "currency", source: "calc", feas: "hard", lineage: "Heuristic adjustment of rep amount based on historical mid-funnel discount + competitor pressure", notes: "Real-world: would need pricing/discount data + signal model." },
    { name: "Slipped flag", type: "bool", source: "crm", feas: "easy", lineage: "TRUE if previous CloseDate was last quarter" }
  ],
  "COHORTS": [
    { name: "Win rate by cohort", type: "percent", source: "calc", feas: "easy", lineage: "GROUP BY dimension → Won/(Won+Lost)" },
    { name: "Cycle by cohort", type: "number", source: "calc", feas: "easy", lineage: "GROUP BY dimension → AVG(cycle)" },
    { name: "ASP by cohort", type: "currency", source: "calc", feas: "easy", lineage: "GROUP BY dimension → AVG(Amount)" },
    { name: "Cohort reach per stage", type: "percent", source: "calc", feas: "easy", lineage: "Reached stage N / cohort total" }
  ],
  "FORECAST · F-SNAP · T-MACHINE": [
    { name: "Forecast snapshot history", type: "object", source: "calc", feas: "hard", lineage: "Weekly snapshot table of Forecast Category × Owner × Amount", notes: "Most CRMs don't store snapshots — needs custom history table or Snowflake daily dump." },
    { name: "Week-over-week movements", type: "object", source: "calc", feas: "hard", lineage: "Diff snapshots: in/out/slip/pull/won/lost", notes: "Same requirement as above." },
    { name: "Sandbagger detection", type: "calc", source: "calc", feas: "hard", lineage: "Compare rep call vs actual booked over 4Q · variance threshold" },
    { name: "Anomaly flags (Time Machine)", type: "object", source: "calc", feas: "med", lineage: "Rules: multi-stage jump, amount + stage same week, stuck > N weeks" },
    { name: "Pipeline waterfall components", type: "object", source: "calc", feas: "med", lineage: "Period-over-period diff: opening → added → pulled → increased → decreased → slipped → won → lost → ending", notes: "Needs amount-change audit log + stage-history." }
  ],
  "REPS": [
    { name: "Quota / Target", type: "currency", source: "manual", feas: "easy", lineage: "Comp plan, manually entered or HRIS sync" },
    { name: "Closed (QTD/YTD)", type: "currency", source: "calc", feas: "easy", lineage: "SUM(Won) WHERE OwnerId AND CloseDate IN window" },
    { name: "Attainment", type: "percent", source: "calc", feas: "easy", lineage: "Closed / Quota" },
    { name: "Win Rate", type: "percent", source: "calc", feas: "easy", lineage: "Won / (Won + Lost)" },
    { name: "Pipe coverage", type: "ratio", source: "calc", feas: "easy", lineage: "OpenPipe / RemainingQuota" },
    { name: "Activities per week", type: "number", source: "activity", feas: "easy", lineage: "COUNT(Activity) / weeks" },
    { name: "Rep success factors", type: "object", source: "calc", feas: "hard", lineage: "Compare top-quartile to median: activity, multi-thread, MEDDIC fields filled, deal mix", notes: "Real version: regression on win/loss." }
  ],
  "ACCOUNTS": [
    { name: "ARR", type: "currency", source: "finance", feas: "med", lineage: "Billing system or recurring product totals on the Account" },
    { name: "Health (G/Y/R)", type: "enum", source: "calc", feas: "hard", lineage: "Composite: usage trend + NPS + tickets + last-touch + exec meetings + churn signals", notes: "Gainsight/ChurnZero territory." },
    { name: "ICP Fit components", type: "object", source: "calc", feas: "med", lineage: "Industry × Size × Tech × Maturity × Geo against ICP definition" },
    { name: "Persona coverage", type: "object", source: "calc", feas: "med", lineage: "Match Contact roles vs ideal persona list" },
    { name: "Buying signals", type: "object", source: "marketing", feas: "smoke", lineage: "Pricing-page visits, doc downloads, competitor research, news events", notes: "Bombora/G2 intent data → real-world expensive + noisy." },
    { name: "Stakeholder sentiment", type: "enum", source: "activity", feas: "hard", lineage: "Gong/Chorus NLP on calls + email tone" },
    { name: "30-day activity heatmap", type: "array", source: "activity", feas: "easy", lineage: "Daily Activity count" },
    { name: "Health trend (12w)", type: "array", source: "calc", feas: "med", lineage: "Weekly health score history" }
  ],
  "RENEWALS · REN·REVIEW": [
    { name: "ARR up for renewal", type: "currency", source: "finance", feas: "med", lineage: "Account.ARR WHERE renewal date IN window" },
    { name: "GRR (Gross Retention)", type: "percent", source: "calc", feas: "med", lineage: "Retained ARR / Up-for-Renewal ARR (excluding expansion)" },
    { name: "NRR (Net Retention)", type: "percent", source: "calc", feas: "med", lineage: "(Renewed + Expansion − Downgrades) / Opening ARR" },
    { name: "Churn Signal Score", type: "number", source: "calc", feas: "hard", lineage: "Composite: usage Δ + NPS + tickets + last-touch + exec meetings", notes: "Tunable model, needs validation against historical churn." },
    { name: "Usage delta", type: "percent", source: "product", feas: "med", lineage: "Product analytics: 30d active users or feature usage trend" },
    { name: "NPS trend", type: "enum", source: "product", feas: "med", lineage: "NPS survey results · low coverage in most B2B" },
    { name: "Support ticket count", type: "number", source: "crm", feas: "easy", lineage: "COUNT(Case) WHERE AccountId AND open OR recent" },
    { name: "Exec meeting count", type: "number", source: "activity", feas: "easy", lineage: "COUNT(Activity) WHERE AccountId AND ContactRole = exec" },
    { name: "Expansion opportunity availability", type: "bool", source: "calc", feas: "easy", lineage: "TRUE if productCount < cap" },
    { name: "Next Action (computed)", type: "text", source: "calc", feas: "med", lineage: "Heuristic: ChurnSig > 80 → exec escalate, 65 → save play, etc." }
  ]
};

// SOURCE LEGEND
const SOURCE_LEGEND = {
  crm:        { color:"src-crm",       label:"CRM (Salesforce)" },
  calc:       { color:"src-calc",      label:"Calculated" },
  marketing:  { color:"src-marketing", label:"Marketing Automation" },
  activity:   { color:"src-activity",  label:"Activity / Revenue Intelligence (Gong, Outreach)" },
  product:    { color:"src-product",   label:"Product Analytics" },
  finance:    { color:"src-finance",   label:"Finance / Billing" },
  manual:     { color:"src-manual",    label:"Manual / HRIS" }
};

const FEAS_LEGEND = {
  easy:  { label:"EASY",  desc:"Direct CRM field or simple aggregation. Reliable out of the box." },
  med:   { label:"MED",   desc:"Multi-system join or moderate calc. Requires integration but standard." },
  hard:  { label:"HARD",  desc:"Needs ML, NLP, or external enrichment. Real value, real cost." },
  smoke: { label:"SMOKE", desc:"Too good to be true: data most orgs can't get clean. Manual or sampled in practice." }
};

const ADMIN_TABS = [
  { id: "dictionary", label: "Field dictionary" },
  { id: "integrations", label: "Integrations" },
  { id: "scoring", label: "Scoring engine" },
];

function AdminPage() {
  const { openPopout } = useApp();
  const [adminTab, setAdminTab] = useStateAd("dictionary");

  useEffect(() => {
    try {
      const tab = sessionStorage.getItem("rcr_admin_tab");
      if (tab) {
        setAdminTab(tab);
        sessionStorage.removeItem("rcr_admin_tab");
      }
    } catch (e) {}
  }, []);

  // Stats
  const stats = useMemoAd(() => {
    let total = 0, easy = 0, med = 0, hard = 0, smoke = 0;
    const sourceCount = {};
    Object.values(FIELDS).forEach(rows => {
      rows.forEach(f => {
        total++;
        if (f.feas === "easy") easy++;
        if (f.feas === "med") med++;
        if (f.feas === "hard") hard++;
        if (f.feas === "smoke") smoke++;
        sourceCount[f.source] = (sourceCount[f.source] || 0) + 1;
      });
    });
    return { total, easy, med, hard, smoke, sourceCount };
  }, []);

  return (
    <>
      <div className="admin-summary">
        <div className="admin-summary-cell"><div className="k">Tabs</div><div className="v">{Object.keys(FIELDS).length}</div></div>
        <div className="admin-summary-cell"><div className="k">Total Fields</div><div className="v">{stats.total}</div></div>
        <div className="admin-summary-cell"><div className="k">Easy</div><div className="v up">{stats.easy}</div></div>
        <div className="admin-summary-cell"><div className="k">Medium</div><div className="v fl">{stats.med}</div></div>
        <div className="admin-summary-cell"><div className="k">Hard</div><div className="v dn">{stats.hard}</div></div>
        <div className="admin-summary-cell"><div className="k">Smoke Test</div><div className="v" style={{color:"#b48cf0"}}>{stats.smoke}</div></div>
      </div>

      {/* Action toolbar */}
      <div className="admin-toolbar">
        <span className="dim" style={{fontSize:10, letterSpacing:".14em", fontWeight:700}}>DATA STATE</span>
        <span className="tag n">DUMMY · 220 deals · 32 reps · 110 accounts · 14 campaigns · 80 renewals</span>
        <span style={{flex:1}}></span>
        <span className="btn" onClick={() => {
          try { localStorage.removeItem("v2_deals_edits"); localStorage.removeItem("v2_deals_sort"); } catch(e) {}
          alert("✓ Reverted to canonical dummy data.\\n\\nAll local edits to deals (amount/stage/forecast/etc) and saved sort orders cleared. Reload to see the reset.");
        }}>↺ REVERT TO DUMMY DATA</span>
        <span className="btn danger" onClick={() => {
          if (confirm("Clear ALL local state — edits, sorts, tweaks, macros? This cannot be undone.")) {
            try { localStorage.clear(); } catch(e) {}
            location.reload();
          }
        }}>⚠ FULL RESET</span>
      </div>

      <Tape label="ADMIN TAPE"/>

      <div className="admin-subnav">
        {ADMIN_TABS.map(t => (
          <span key={t.id} className={"chip" + (adminTab === t.id ? " on" : "")} onClick={() => setAdminTab(t.id)}>{t.label}</span>
        ))}
      </div>

      {adminTab === "integrations" && window.IntegrationsSetup && <window.IntegrationsSetup />}
      {adminTab === "scoring" && window.AdminScoringEngine && <window.AdminScoringEngine />}

      {adminTab === "dictionary" && <>
      {/* Export / Upload */}
      <div className="admin-import-export">
        <div className="aie-section">
          <div className="aie-h">
            <div className="aie-title">📥 EXPORT TEMPLATE</div>
            <div className="aie-sub">Download a CSV / Excel template tailored to a tab's required fields — give to your CRM admin or data team to fill in.</div>
          </div>
          <div className="aie-buttons">
            {Object.keys(FIELDS).map(tab => (
              <span key={tab} className="btn" onClick={() => exportTemplate(tab, FIELDS[tab])}>↓ {tab.split("(")[0].trim()}</span>
            ))}
            <span className="btn primary" onClick={() => exportAllTemplate()}>↓ ALL TABS (combined workbook)</span>
          </div>
        </div>

        <div className="aie-section">
          <div className="aie-h">
            <div className="aie-title">📤 DATA UPLOAD</div>
            <div className="aie-sub">Drop filled-in CSV / Excel / JSON files here. The platform parses, validates, and routes data to the right screens.</div>
          </div>
          <UploadDropzone/>
        </div>
      </div>

      {/* Org Metadata */}
      <OrgMetadata/>

      {/* Alert Drivers */}
      <AlertDriversSection/>

      {/* Legend */}
      <div className="zone" style={{margin:8}}>
        <div className="zone-h"><span>LEGEND</span></div>
        <div style={{padding:"10px 14px", display:"grid", gridTemplateColumns:"1fr 1fr", gap:14}}>
          <div>
            <div className="dim" style={{fontSize:9, letterSpacing:".14em", fontWeight:700, marginBottom:6}}>DATA SOURCES</div>
            <div style={{display:"flex", flexDirection:"column", gap:4}}>
              {Object.entries(SOURCE_LEGEND).map(([k, v]) => (
                <div key={k} style={{display:"flex", alignItems:"center", gap:8, fontSize:11}}>
                  <span className={"field-source " + v.color}>{k.toUpperCase()}</span>
                  <span className="muted">{v.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="dim" style={{fontSize:9, letterSpacing:".14em", fontWeight:700, marginBottom:6}}>FEASIBILITY</div>
            <div style={{display:"flex", flexDirection:"column", gap:4}}>
              {Object.entries(FEAS_LEGEND).map(([k, v]) => (
                <div key={k} style={{display:"flex", alignItems:"flex-start", gap:8, fontSize:11}}>
                  <span className={"feas-badge feas-" + k}>{v.label}</span>
                  <span className="muted">{v.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Smoke test summary */}
      {stats.smoke > 0 && (
        <div className="zone" style={{margin:8, borderLeft:"3px solid #b48cf0"}}>
          <div className="zone-h"><span style={{color:"#b48cf0"}}>⚠ SMOKE TEST · {stats.smoke} FIELDS REQUIRE REALITY CHECK</span></div>
          <div style={{padding:"10px 14px", fontSize:11.5, lineHeight:1.6, color:"var(--muted)"}}>
            These fields look great in mockups but are routinely poor-quality in real Salesforce orgs.
            Surface them in the product, but plan for low data coverage early. Common gaps:
            <ul style={{margin:"6px 0 0 16px", padding:0}}>
              <li><b>Channel mix per campaign</b> — most campaigns aren't tagged at this granularity</li>
              <li><b>Buying signals (intent data)</b> — Bombora/G2 are noisy and expensive</li>
              <li><b>Stakeholder sentiment</b> — requires Gong/Chorus + months of conversation data</li>
            </ul>
          </div>
        </div>
      )}

      {/* Field tables per tab */}
      {Object.entries(FIELDS).map(([tab, fields]) => (
        <div key={tab} className="admin-section">
          <div className="admin-section-h">
            <div>
              <div className="title">{tab}</div>
              <div className="sub">{fields.length} fields · {fields.filter(f=>f.feas==="easy").length} easy · {fields.filter(f=>f.feas==="med").length} med · {fields.filter(f=>f.feas==="hard").length} hard · {fields.filter(f=>f.feas==="smoke").length} smoke</div>
            </div>
          </div>
          <table className="field-table">
            <thead>
              <tr>
                <th style={{width:240}}>Field</th>
                <th style={{width:80}}>Type</th>
                <th style={{width:120}}>Source</th>
                <th style={{width:60}}>Feas</th>
                <th>Lineage / how it's computed</th>
                <th style={{width:280}}>Notes / caveats</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f, i) => (
                <tr key={i}>
                  <td><span className="field-name">{f.name}</span></td>
                  <td><span className="field-type">{f.type}</span></td>
                  <td><span className={"field-source " + (SOURCE_LEGEND[f.source]?.color || "src-manual")}>{f.source.toUpperCase()}</span></td>
                  <td><span className={"feas-badge feas-" + f.feas}>{(FEAS_LEGEND[f.feas]?.label || f.feas).toUpperCase()}</span></td>
                  <td className="muted" style={{fontFamily:"JetBrains Mono, monospace", fontSize:10.5, whiteSpace:"normal"}}>{f.lineage}</td>
                  <td className="muted" style={{fontSize:10.5, whiteSpace:"normal"}}>{f.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <div className="zone" style={{margin:8}}>
        <div className="zone-h"><span>BUILD COMPLEXITY ESTIMATE</span></div>
        <div style={{padding:"10px 14px", fontSize:11.5, lineHeight:1.7}}>
          <p><b className="up">Easy fields ({stats.easy}):</b> deliverable in a 2-week sprint with a Salesforce admin.
          Standard reports, custom report types, formula fields, simple summary rollups.</p>
          <p><b className="fl">Medium fields ({stats.med}):</b> 1–2 quarter integration project.
          Marketing Automation (HubSpot/Marketo) + Outreach/Salesloft + product analytics ETL into a warehouse (Snowflake/BigQuery).
          Stage-history tracking, multi-touch attribution model, snapshot tables.</p>
          <p><b className="dn">Hard fields ({stats.hard}):</b> needs revenue intelligence + ML.
          Gong/Chorus for conversation NLP, Clari/Aviso for forecast snapshots + risk scoring, a data team for model training. 6–12 months to production-grade.</p>
          <p style={{color:"#b48cf0"}}><b>Smoke test ({stats.smoke}):</b> beware demos. Plan for partial coverage day one — most orgs get 30-50% of these clean and improve over time. Build the UI to degrade gracefully when data is missing.</p>
        </div>
      </div>
      </>}
    </>
  );
}

Object.assign(window, { AdminPage });


// ---- CSV export helpers ------------------------------------------------
function exportTemplate(tab, fields) {
  const header = ["Field Name","Type","Source","Feasibility","Lineage","Notes","YOUR DATA HERE"].join(",");
  const lines = [header];
  fields.forEach(f => {
    const row = [f.name, f.type, f.source, f.feas, '"' + (f.lineage||"").replace(/"/g,'""') + '"', '"' + (f.notes||"").replace(/"/g,'""') + '"', ""].join(",");
    lines.push(row);
  });
  const blob = new Blob([lines.join("\n")], {type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "template-" + tab.replace(/[^a-z0-9]+/gi,"-").toLowerCase() + ".csv";
  a.click();
  URL.revokeObjectURL(url);
}
function exportAllTemplate() {
  const lines = ["# Tab,Field Name,Type,Source,Feasibility,Lineage,Notes,YOUR DATA HERE"];
  Object.entries(FIELDS).forEach(([tab, fields]) => {
    fields.forEach(f => {
      const row = ['"' + tab + '"', f.name, f.type, f.source, f.feas, '"' + (f.lineage||"").replace(/"/g,'""') + '"', '"' + (f.notes||"").replace(/"/g,'""') + '"', ""].join(",");
      lines.push(row);
    });
  });
  const blob = new Blob([lines.join("\n")], {type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "revops-control-room-all-fields.csv";
  a.click();
  URL.revokeObjectURL(url);
}
window.exportTemplate = exportTemplate;
window.exportAllTemplate = exportAllTemplate;

// ---- Upload Dropzone ---------------------------------------------------
function UploadDropzone() {
  const [files, setFiles] = React.useState([]);
  const [drag, setDrag] = React.useState(false);
  const onDrop = (e) => {
    e.preventDefault(); setDrag(false);
    const newFiles = [...e.dataTransfer.files].map(f => ({
      name: f.name, size: f.size, status:"queued"
    }));
    setFiles(prev => [...prev, ...newFiles]);
    // Simulate processing
    setTimeout(() => {
      setFiles(prev => prev.map((f, i) =>
        prev.indexOf(f) >= prev.length - newFiles.length ? { ...f, status:"parsed", rows: Math.floor(Math.random()*4200 + 30) } : f
      ));
    }, 700);
  };
  const onSelect = (e) => {
    const newFiles = [...e.target.files].map(f => ({
      name: f.name, size: f.size, status:"queued"
    }));
    setFiles(prev => [...prev, ...newFiles]);
    setTimeout(() => {
      setFiles(prev => prev.map((f, i) =>
        prev.indexOf(f) >= prev.length - newFiles.length ? { ...f, status:"parsed", rows: Math.floor(Math.random()*4200 + 30) } : f
      ));
    }, 700);
  };
  return React.createElement("div", null,
    React.createElement("label", {
      className: "aie-drop" + (drag ? " on" : ""),
      onDragEnter: e => { e.preventDefault(); setDrag(true); },
      onDragOver: e => { e.preventDefault(); setDrag(true); },
      onDragLeave: e => setDrag(false),
      onDrop
    },
      React.createElement("div", {className:"aie-drop-icon"}, "↓"),
      React.createElement("div", {className:"aie-drop-title"}, "Drop CSV / XLSX / JSON files here"),
      React.createElement("div", {className:"aie-drop-sub"}, "or click to select files"),
      React.createElement("input", {type:"file", multiple: true, onChange:onSelect, style:{display:"none"}, accept:".csv,.xlsx,.json"})
    ),
    files.length > 0 && React.createElement("div", {className:"aie-files"},
      files.map((f, i) => React.createElement("div", {key:i, className:"aie-file"},
        React.createElement("span", {className:"aie-file-name"}, f.name),
        React.createElement("span", {className:"aie-file-size"}, (f.size/1024).toFixed(1) + " KB"),
        React.createElement("span", {className:"aie-file-status " + (f.status === "parsed" ? "up" : "fl")},
          f.status === "queued" ? "⟳ parsing..." : "✓ parsed · " + (f.rows||0).toLocaleString() + " rows · routed"
        )
      ))
    )
  );
}
window.UploadDropzone = UploadDropzone;


// ==========================================================================
// ORG METADATA — the data we actually need to run this thing for real
// ==========================================================================
function OrgMetadata() {
  const [expanded, setExpanded] = React.useState(null);

  const sections = [
    {
      id: "people",
      title: "👥 PEOPLE & TEAMS",
      summary: "Reps, managers, pods, roles, segment ownership",
      count: 32,
      fields: [
        { name:"rep.id",            ex:"REP-101",                 source:"CRM User.Id",       feas:"easy",  notes:"Primary key for everything rep-related" },
        { name:"rep.name",          ex:"Jordan Park",             source:"CRM User.Name",     feas:"easy" },
        { name:"rep.email",         ex:"j.park@yourco.com",       source:"CRM User.Email",    feas:"easy" },
        { name:"rep.handle",        ex:"j.park",                  source:"calculated",        feas:"easy",  notes:"For tags @-mentions" },
        { name:"rep.managerId",     ex:"REP-201",                 source:"CRM User.ManagerId", feas:"easy", notes:"Required for rollups + 1:1 prep" },
        { name:"rep.podId",         ex:"POD-A",                   source:"manual / HRIS",     feas:"med",   notes:"Pod = team or squad; custom field" },
        { name:"rep.podName",       ex:"Pod A — NAM ENT",         source:"derived",           feas:"easy" },
        { name:"rep.role",          ex:"AE",                      source:"CRM User.Role",     feas:"easy",  notes:"AE/SDR/BDR/CSM/SE — drives different reporting" },
        { name:"rep.segment",       ex:"ENT",                     source:"territory mapping", feas:"med",   notes:"Mapped from territory plan" },
        { name:"rep.region",        ex:"NAMER",                   source:"territory mapping", feas:"med" },
        { name:"rep.tenure (years)",ex:"2.4",                     source:"HRIS",              feas:"med",   notes:"From hire date — needed for ramp logic" },
        { name:"rep.hireDate",      ex:"2024-01-15",              source:"HRIS",              feas:"med" },
        { name:"rep.ramped (bool)", ex:"true",                    source:"calculated",        feas:"easy",  notes:"tenure > 9 months (config)" },
        { name:"rep.startDate",     ex:"2024-04-01",              source:"HRIS / comp plan",  feas:"med",   notes:"Quota effective from" },
        { name:"rep.active",        ex:"true",                    source:"HRIS",              feas:"easy" }
      ]
    },
    {
      id: "quotas",
      title: "🎯 QUOTAS & TARGETS",
      summary: "Per-person, per-quarter, per-team — annual plan + comp model",
      count: 32 * 4 + 4,
      fields: [
        { name:"quota.repId",        ex:"REP-101",                source:"comp plan",          feas:"manual", notes:"FK to rep" },
        { name:"quota.fiscalYear",   ex:"FY26",                   source:"comp plan",          feas:"manual" },
        { name:"quota.fiscalQuarter",ex:"Q2",                     source:"comp plan",          feas:"manual" },
        { name:"quota.amount",       ex:"$1.2M",                  source:"comp plan",          feas:"manual", notes:"Often loaded from spreadsheet per quarter" },
        { name:"quota.productMix",   ex:"Core $900K / Add-on $300K", source:"comp plan",       feas:"hard",   notes:"Many orgs split by product line" },
        { name:"quota.compModel",    ex:"5% base + 2x accelerator >100%", source:"comp plan",  feas:"manual", notes:"Drives 'cost of slip' calcs" },
        { name:"team.id",            ex:"TEAM-NAMENT",            source:"derived",            feas:"easy" },
        { name:"team.target",        ex:"$13.5M Q",               source:"sum of reps",        feas:"easy" },
        { name:"team.stretchTarget", ex:"$15.5M",                 source:"plan",               feas:"manual", notes:"Common in board-level plans" },
        { name:"fy.startMonth",      ex:"02",                     source:"finance config",     feas:"manual", notes:"Most companies' FY ≠ calendar Q" },
        { name:"fy.quarters",        ex:"[Q1: Feb-Apr, ...]",     source:"finance config",     feas:"manual" }
      ]
    },
    {
      id: "territories",
      title: "🗺️ TERRITORY & SEGMENT MAPPING",
      summary: "Who owns which accounts/segments — drives routing + attribution",
      count: 8,
      fields: [
        { name:"territory.id",       ex:"TER-NAM-ENT-01",         source:"manual",             feas:"manual" },
        { name:"territory.name",     ex:"NAM Enterprise · Northeast", source:"manual",         feas:"manual" },
        { name:"territory.ownerId",  ex:"REP-101",                source:"manual",             feas:"manual" },
        { name:"territory.criteria", ex:"{segment:'ENT', state:['NY','MA']}", source:"manual", feas:"med",    notes:"Routing rules — Salesforce assignment" },
        { name:"segment.tiers",      ex:"ENT (>$5B), MM ($500M-5B), SMB", source:"manual",      feas:"manual" },
        { name:"account.tierOverride", ex:"upgrade Acme to ENT",  source:"manual",             feas:"manual" }
      ]
    },
    {
      id: "stages",
      title: "📊 STAGE & FORECAST CONFIG",
      summary: "Pipeline stage definitions, default probabilities, forecast categories",
      count: 7,
      fields: [
        { name:"stage.name",         ex:"Discovery, SQL, Proposal, Negotiation, Verbal, Closed Won, Closed Lost", source:"CRM picklist", feas:"easy" },
        { name:"stage.order",        ex:"1, 2, 3, 4, 5, 6, 7",    source:"CRM",                feas:"easy" },
        { name:"stage.defaultProb",  ex:"10%, 22%, 45%, 65%, 85%, 100%, 0%", source:"CRM",     feas:"easy", notes:"Used for weighted pipe" },
        { name:"stage.expectedDays", ex:"21d, 18d, 30d, 22d, 12d", source:"calculated",        feas:"med",   notes:"From historical cycle data — drives Pipeline Focus Gauge" },
        { name:"forecast.categories",ex:"Pipeline, Best Case, Commit, Closed", source:"CRM",   feas:"easy" },
        { name:"forecast.lockDate",  ex:"every Tuesday 5pm",      source:"config",             feas:"easy",  notes:"When the weekly snapshot is taken" }
      ]
    },
    {
      id: "deals",
      title: "💼 DEAL FIELDS (Opportunity)",
      summary: "Core CRM deal record — fields the screens actually read",
      count: 30,
      fields: [
        { name:"deal.id",            ex:"OPP-4192",               source:"CRM",                feas:"easy" },
        { name:"deal.name",          ex:"Atlas Logistics — Platform", source:"CRM",            feas:"easy" },
        { name:"deal.accountId",     ex:"ACC-1009",               source:"CRM",                feas:"easy" },
        { name:"deal.ownerId",       ex:"REP-104",                source:"CRM",                feas:"easy" },
        { name:"deal.stage",         ex:"Negotiation",            source:"CRM",                feas:"easy" },
        { name:"deal.amount",        ex:"$420,000",               source:"CRM",                feas:"easy" },
        { name:"deal.probability",   ex:"0.65",                   source:"CRM or stage default", feas:"easy" },
        { name:"deal.forecastCategory", ex:"Commit",              source:"CRM",                feas:"easy",  notes:"Drives most of Forecast page" },
        { name:"deal.closeDate",     ex:"2026-06-14",             source:"CRM",                feas:"easy" },
        { name:"deal.createdDate",   ex:"2026-02-08",             source:"CRM",                feas:"easy" },
        { name:"deal.stageEntryDate",ex:"2026-04-22",             source:"CRM stage history",  feas:"med",   notes:"Requires Stage History tracking enabled" },
        { name:"deal.lastActivity",  ex:"2026-05-10",             source:"activity",           feas:"easy" },
        { name:"deal.competitor",    ex:"Salesforce",             source:"CRM custom field",   feas:"med",   notes:"Often single-pick, sometimes free text — needs normalization" },
        { name:"deal.products",      ex:"['Core','Forecast']",    source:"CRM line items",     feas:"easy" },
        { name:"deal.campaignId",    ex:"CAM-52",                 source:"CRM primary campaign source", feas:"med", notes:"Multi-touch attribution is harder" },
        { name:"deal.discountPct",   ex:"0.18",                   source:"CRM custom field",   feas:"med",   notes:"For pricing analytics" },
        { name:"deal.contractTermMonths", ex:"24",                source:"CPQ",                feas:"med" },
        { name:"deal.previousCloseDate", ex:"2026-03-31",         source:"audit log",          feas:"hard",  notes:"For 'slipped' detection — needs history" },
        { name:"deal.slippedQ",      ex:"true",                   source:"calculated",         feas:"med",   notes:"prev closeDate was in prior fiscal Q" },
        { name:"deal.riskFactors",   ex:"['no activity 14d',...]", source:"computed",          feas:"hard",  notes:"Rules engine on signals + risk model" },
        { name:"deal.nextStep",      ex:"Send mutual close plan", source:"CRM",                feas:"easy",  notes:"Hygiene; often unfilled" },
        { name:"deal.multiThread",   ex:"4",                      source:"COUNT(OpportunityContactRole)", feas:"easy" }
      ]
    },
    {
      id: "accounts",
      title: "🏢 ACCOUNT FIELDS",
      summary: "Company-level data including firmographics, health, hierarchy",
      count: 15,
      fields: [
        { name:"account.id",         ex:"ACC-1009",               source:"CRM",                feas:"easy" },
        { name:"account.name",       ex:"Atlas Logistics",        source:"CRM",                feas:"easy" },
        { name:"account.parentId",   ex:"ACC-0995",               source:"CRM hierarchy",      feas:"med",   notes:"For parent/child rollups" },
        { name:"account.segment",    ex:"ENT",                    source:"territory mapping",  feas:"med" },
        { name:"account.region",     ex:"NAMER",                  source:"CRM",                feas:"easy" },
        { name:"account.vertical",   ex:"Logistics",              source:"CRM picklist",       feas:"med",   notes:"Should be normalized — often is not" },
        { name:"account.employees",  ex:"4,820",                  source:"enrichment (Clearbit/ZI)", feas:"med", notes:"Stale within months" },
        { name:"account.arr",        ex:"$2.4M",                  source:"billing system",     feas:"med",   notes:"Multiple sources of truth common" },
        { name:"account.tenure",     ex:"3 years",                source:"calculated",         feas:"easy" },
        { name:"account.productCount", ex:"3",                    source:"calculated",         feas:"easy" },
        { name:"account.health",     ex:"GREEN/YELLOW/RED",       source:"CSM tool",           feas:"hard",  notes:"Gainsight/ChurnZero or rules engine" },
        { name:"account.healthScore",ex:"78",                     source:"calculated",         feas:"hard" },
        { name:"account.csmId",      ex:"REP-220",                source:"CRM",                feas:"easy" },
        { name:"account.icpScore",   ex:"82",                     source:"calculated",         feas:"med",   notes:"Industry × Size × Tech × Maturity × Geo" },
        { name:"account.lastTouchDate", ex:"2026-04-30",          source:"activity",           feas:"easy" }
      ]
    },
    {
      id: "activity",
      title: "📞 ACTIVITY (TASKS, EVENTS, CALLS, EMAILS)",
      summary: "Every touch logged — drives Activity tab + War Room timeline",
      count: 10,
      fields: [
        { name:"activity.id",        ex:"TASK-882392",            source:"CRM",                feas:"easy" },
        { name:"activity.type",      ex:"Email/Call/Meeting/Note/Task", source:"CRM",          feas:"easy" },
        { name:"activity.subType",   ex:"Outbound Email",         source:"CRM",                feas:"easy" },
        { name:"activity.ownerId",   ex:"REP-104",                source:"CRM",                feas:"easy" },
        { name:"activity.relatedToId", ex:"OPP-4192 / ACC-1009",  source:"CRM",                feas:"easy" },
        { name:"activity.timestamp", ex:"2026-05-12T14:22:00Z",   source:"CRM",                feas:"easy" },
        { name:"activity.outcome",   ex:"connected/voicemail/positive", source:"CRM picklist", feas:"med",   notes:"Hygiene matters — reps often skip" },
        { name:"activity.duration",  ex:"22m",                    source:"dialer / calendar",  feas:"med",   notes:"Outreach/Salesloft/Gong" },
        { name:"activity.sentiment", ex:"positive",               source:"Gong/Chorus NLP",    feas:"hard",  notes:"Requires conversation intelligence" },
        { name:"activity.replyRate (rep)", ex:"0.062",            source:"calculated",         feas:"med",   notes:"Outreach API gives this directly" }
      ]
    },
    {
      id: "marketing",
      title: "📢 MARKETING (LEADS, CAMPAIGNS, ATTRIBUTION)",
      summary: "Demand side — leads, MQL gates, campaign membership, attribution",
      count: 12,
      fields: [
        { name:"lead.id",            ex:"LD-018822",              source:"MAP (HubSpot/Marketo/Pardot)", feas:"easy" },
        { name:"lead.status",        ex:"MQL",                    source:"MAP",                feas:"easy" },
        { name:"lead.mqlDate",       ex:"2026-04-18",             source:"MAP",                feas:"easy" },
        { name:"lead.salDate",       ex:"2026-04-21",             source:"CRM",                feas:"easy" },
        { name:"lead.sourceCampaignId", ex:"CAM-52",              source:"MAP",                feas:"easy" },
        { name:"lead.icpFit",        ex:"Ideal / Good / Stretch / Poor", source:"calculated", feas:"med",   notes:"Custom score; req. enrichment" },
        { name:"campaign.id",        ex:"CAM-52",                 source:"MAP",                feas:"easy" },
        { name:"campaign.spend",     ex:"$28,000",                source:"finance / MAP",      feas:"med" },
        { name:"campaign.type",      ex:"Webinar/Outbound/Field/Paid/Content/Email", source:"MAP", feas:"easy" },
        { name:"campaign.attributionModel", ex:"first-touch / last-touch / multi-touch (W-shaped)", source:"config", feas:"hard", notes:"Major architectural decision" },
        { name:"campaign.influencedOpps", ex:"[OPP-X, OPP-Y]",    source:"calculated",         feas:"med" },
        { name:"campaign.sourcedRevenue", ex:"$1.2M",             source:"calculated",         feas:"med" }
      ]
    },
    {
      id: "renewals",
      title: "🔁 RENEWALS & CUSTOMER",
      summary: "Renewal book, usage, NPS, support, churn signals",
      count: 11,
      fields: [
        { name:"renewal.accountId",  ex:"ACC-1009",               source:"CRM/CSM",            feas:"easy" },
        { name:"renewal.date",       ex:"2026-09-30",             source:"CRM / Contract",     feas:"easy" },
        { name:"renewal.arr",        ex:"$2.4M",                  source:"billing",            feas:"med" },
        { name:"renewal.csmId",      ex:"REP-220",                source:"CRM",                feas:"easy" },
        { name:"renewal.usageDelta30d", ex:"-0.18",               source:"product analytics",  feas:"med",   notes:"Requires product telemetry pipeline" },
        { name:"renewal.nps",        ex:"42 (Promoter)",          source:"NPS survey",         feas:"med",   notes:"Low response rates in B2B" },
        { name:"renewal.supportTickets30d", ex:"12",              source:"support system (Zendesk)", feas:"easy" },
        { name:"renewal.execMeetings90d", ex:"3",                 source:"activity",           feas:"easy" },
        { name:"renewal.churnSignal",ex:"68",                     source:"calculated",         feas:"hard",  notes:"Composite — needs tuning" },
        { name:"renewal.status",     ex:"At Risk / Watch / On Track", source:"derived",        feas:"easy" },
        { name:"renewal.flags",      ex:"['Usage ↓18%', 'No CSM touch 32d']", source:"calculated", feas:"med" }
      ]
    },
    {
      id: "config",
      title: "⚙️ APP CONFIG & THRESHOLDS",
      summary: "Tunable thresholds and business rules driving alerts/calculations",
      count: 12,
      fields: [
        { name:"config.coverageTarget", ex:"3.0×",                source:"config",             feas:"manual" },
        { name:"config.commitFloor",  ex:"55%",                   source:"config",             feas:"manual", notes:"Below this, mgr flagged" },
        { name:"config.stalledDayThreshold", ex:"35d",            source:"config",             feas:"manual" },
        { name:"config.churnSigThreshold", ex:"65 = at-risk",     source:"config",             feas:"manual" },
        { name:"config.usageDeltaAlertPct", ex:"-0.10",           source:"config",             feas:"manual" },
        { name:"config.activityFloors", ex:"emails:200/wk, calls:80/wk", source:"config",      feas:"manual" },
        { name:"config.replyRateFloor", ex:"0.04",                source:"config",             feas:"manual" },
        { name:"config.callConnectFloor", ex:"0.15",              source:"config",             feas:"manual" },
        { name:"config.warRoomScoreFormula", ex:"weighted",       source:"config",             feas:"med",    notes:"Tunable" },
        { name:"config.fiscalYearStart", ex:"02-01",              source:"finance",            feas:"manual" },
        { name:"config.dashCadence", ex:"snapshot every Tue 5pm", source:"job scheduler",      feas:"med" },
        { name:"config.aiBudgetMonthly", ex:"$2,400",             source:"finance",            feas:"manual", notes:"Claude API token cap" }
      ]
    }
  ];

  const totalFields = sections.reduce((s, x) => s + x.fields.length, 0);

  return React.createElement("div", {className:"admin-section", style:{marginTop:8}},
    React.createElement("div", {className:"admin-section-h"},
      React.createElement("div", null,
        React.createElement("div", {className:"title"}, "🏗️ ORG METADATA · MAKE THIS REAL"),
        React.createElement("div", {className:"sub"}, "What the platform needs to know about YOUR org · " + totalFields + " fields across " + sections.length + " object types")
      )
    ),
    React.createElement("div", {style:{padding:"10px 14px", borderBottom:"1px solid var(--hair-2)", background:"var(--panel-2)", fontSize:11, lineHeight:1.5, color:"var(--muted)"}},
      "This is the metadata layer — the canonical model of your sales organization. ",
      "Reps, teams, quotas, territory, stages, fields. ",
      React.createElement("b", null, "Filling this in is the prerequisite to going live"),
      ". Click any section to expand the field-by-field schema."
    ),
    React.createElement("div", {className:"om-list"},
      sections.map(s => {
        const isOpen = expanded === s.id;
        return React.createElement("div", {key:s.id, className:"om-section"},
          React.createElement("div", {className:"om-h" + (isOpen ? " open" : ""), onClick:() => setExpanded(isOpen ? null : s.id)},
            React.createElement("span", {className:"om-caret"}, isOpen ? "▾" : "▸"),
            React.createElement("span", {className:"om-title"}, s.title),
            React.createElement("span", {className:"om-summary muted"}, s.summary),
            React.createElement("span", {className:"om-count amber"}, s.fields.length + " fields")
          ),
          isOpen && React.createElement("table", {className:"field-table"},
            React.createElement("thead", null,
              React.createElement("tr", null,
                React.createElement("th", {style:{width:260}}, "Field"),
                React.createElement("th", {style:{width:240}}, "Example"),
                React.createElement("th", {style:{width:160}}, "Source"),
                React.createElement("th", {style:{width:80}}, "Feas"),
                React.createElement("th", null, "Notes")
              )
            ),
            React.createElement("tbody", null,
              s.fields.map((f, i) => React.createElement("tr", {key:i},
                React.createElement("td", null, React.createElement("span", {className:"field-name"}, f.name)),
                React.createElement("td", {className:"muted", style:{fontFamily:"JetBrains Mono, monospace", fontSize:10.5}}, f.ex),
                React.createElement("td", {className:"muted", style:{fontSize:10.5}}, f.source),
                React.createElement("td", null, React.createElement("span", {className:"feas-badge feas-" + f.feas}, (f.feas||"manual").toUpperCase())),
                React.createElement("td", {className:"muted", style:{fontSize:10.5}}, f.notes || "—")
              ))
            )
          )
        );
      })
    )
  );
}
window.OrgMetadata = OrgMetadata;

// ==========================================================================
// ALERT DRIVERS — what fires each alert, what data feeds it, owner
// ==========================================================================
const ALERT_DRIVERS = [
  // DEAL alerts
  { alert:"DEAL · Stalled",            sev:"WARN", trigger:"riskScore > 70 AND stage NOT closed", inputs:"stage age + risk factors + activity recency + close date proximity", owner:"rep + manager", action:"open deal popout → coaching highlight" },
  { alert:"DEAL · Slipped this Q",     sev:"CRIT", trigger:"slippedQ = true AND open", inputs:"audit log of previous closeDate", owner:"rep + manager", action:"force re-call to Best Case or out of forecast" },
  { alert:"DEAL · Closing 7d",         sev:"INFO", trigger:"closeOffset ∈ [0,7] AND open", inputs:"opp.closeDate", owner:"rep", action:"sidebar quick-launch · war room rotation" },
  { alert:"DEAL · Single-threaded",    sev:"WARN", trigger:"multiThread < 3 AND amount ≥ $250K AND stage ≥ Proposal", inputs:"COUNT(OpportunityContactRole)", owner:"rep + manager", action:"persona-gap callout in war room" },
  { alert:"DEAL · No activity 14d",    sev:"WARN", trigger:"lastActivity > 14 AND open", inputs:"activity feed timestamps", owner:"rep", action:"surfaced in war room signal panel" },
  { alert:"DEAL · Same-week amount Δ + stage move", sev:"CRIT", trigger:"amount change AND stage change AND same week", inputs:"deal audit log", owner:"manager + RevOps", action:"Time Machine anomaly · review hygiene" },
  { alert:"DEAL · Multi-stage jump",   sev:"WARN", trigger:"≥2 stage advances in 1 week", inputs:"stage history", owner:"manager", action:"validate progress — sometimes hygiene catch-up" },
  { alert:"DEAL · Verbal but silent",  sev:"WARN", trigger:"stage = Verbal AND lastActivity > 7d", inputs:"activity + stage history", owner:"rep + legal", action:"trigger contract velocity coaching topic" },
  // REP alerts
  { alert:"REP · Cold (ramped <55%)",  sev:"WARN", trigger:"ramped=true AND attainmentQ<0.55", inputs:"quota.amount, COUNT(Won.amount)", owner:"manager", action:"problem zone popout · 1:1 coaching" },
  { alert:"REP · Coverage <2.5×",      sev:"WARN", trigger:"pipelineCoverage<2.5", inputs:"openPipe / remainingQuota", owner:"rep + manager", action:"shift focus to pipe-gen activities" },
  { alert:"REP · No won 45d+",         sev:"WARN", trigger:"lastWonDays>45 AND ramped=true", inputs:"latest Won closeDate per rep", owner:"manager", action:"review activity quality, mentor pairing" },
  { alert:"REP · Email spammer pattern", sev:"WARN", trigger:"emails>700 AND emailReply<0.04", inputs:"activity engagement metrics", owner:"manager + enablement", action:"messaging coaching · activity tab flag" },
  { alert:"REP · Forecast sandbagger", sev:"INFO", trigger:"variance(callable, actual) < -0.15 over 4Q", inputs:"forecast snapshot history", owner:"manager + RevOps", action:"recalibrate calls upward in Snapshot view" },
  { alert:"REP · Forecast overcaller", sev:"WARN", trigger:"variance(callable, actual) > +0.25 over 4Q", inputs:"forecast snapshot history", owner:"manager + RevOps", action:"recalibrate calls downward — credibility risk" },
  // RENEWAL alerts
  { alert:"RNW · At Risk",             sev:"CRIT", trigger:"churnSig > 65 AND status ≠ Closed", inputs:"usage Δ + NPS + tickets + last touch + exec mtgs", owner:"CSM + manager", action:"red flags in Renewal Review" },
  { alert:"RNW · Usage drop >10%",     sev:"WARN", trigger:"usageDelta < -0.10", inputs:"product analytics", owner:"CSM", action:"usage review action in Action Queue" },
  { alert:"RNW · Champion left",       sev:"CRIT", trigger:"former Champion contact AccountStatus changed", inputs:"Contact lifecycle + ContactRole history", owner:"CSM + rep", action:"identify + warm new champion immediately" },
  { alert:"RNW · No exec touch 60d",   sev:"WARN", trigger:"execMeetings90d = 0 AND ARR ≥ $500K", inputs:"activity filtered to exec-titled contacts", owner:"CSM + exec sponsor", action:"book QBR + exec sync this week" },
  // CAMPAIGN alerts
  { alert:"CMP · Low ROI (active)",    sev:"WARN", trigger:"status=Active AND pipelineRatio<3×", inputs:"spend / oppsAmt", owner:"marketing", action:"reallocate spend prompt" },
  { alert:"CMP · CAC > $150K",         sev:"WARN", trigger:"cac > 150000", inputs:"spend / wonLogos", owner:"marketing + finance", action:"efficiency review" },
  { alert:"CMP · No wins after 60d",   sev:"WARN", trigger:"ageDays>60 AND wonAmt=0", inputs:"campaign duration + influenced wons", owner:"marketing", action:"messaging or ICP review" },
  // ORG-LEVEL
  { alert:"ORG · GRR below 92%",       sev:"CRIT", trigger:"retained ARR / up-for-renewal ARR < 0.92", inputs:"renewal book aggregation", owner:"CRO + Customer leadership", action:"renewal review · save plays" },
  { alert:"ORG · Forecast drift >10%", sev:"WARN", trigger:"|currentCallable - 8wkAgoCallable| / 8wkAgoCallable > 0.10", inputs:"forecast snapshots", owner:"CRO + sales leadership", action:"force forecast call recalibration" },
  { alert:"ORG · Pipeline coverage <3×", sev:"WARN", trigger:"openPipe / quotaTarget < 3.0", inputs:"aggregate roll-up", owner:"CRO + marketing", action:"pipe-gen blitz · QBR escalation" }
];

function AlertDriversSection() {
  const [filter, setFilter] = React.useState("ALL");
  const rows = filter === "ALL" ? ALERT_DRIVERS : ALERT_DRIVERS.filter(a => a.sev === filter);
  return React.createElement("div", {className:"admin-section", style:{marginTop:8}},
    React.createElement("div", {className:"admin-section-h"},
      React.createElement("div", null,
        React.createElement("div", {className:"title"}, "🚨 ALERT DRIVERS · " + ALERT_DRIVERS.length + " TRIGGERS"),
        React.createElement("div", {className:"sub"}, "Every alert that fires anywhere in the platform: what triggers it, what data feeds it, who owns it, what action it suggests.")
      ),
      React.createElement("div", {style:{display:"flex", gap:4}},
        ["ALL", "CRIT", "WARN", "INFO"].map(f =>
          React.createElement("span", {key:f, className: "chip" + (filter === f ? " on" : ""), onClick: () => setFilter(f)}, f)
        )
      )
    ),
    React.createElement("table", {className:"field-table"},
      React.createElement("thead", null,
        React.createElement("tr", null,
          React.createElement("th", {style:{width:80}}, "Sev"),
          React.createElement("th", {style:{width:240}}, "Alert"),
          React.createElement("th", null, "Trigger condition"),
          React.createElement("th", null, "Data inputs"),
          React.createElement("th", {style:{width:160}}, "Owner"),
          React.createElement("th", null, "Action / Surface")
        )
      ),
      React.createElement("tbody", null,
        rows.map((a, i) => React.createElement("tr", {key:i},
          React.createElement("td", null,
            React.createElement("span", {className: "tag " + (a.sev === "CRIT" ? "c" : a.sev === "WARN" ? "w" : "b")}, a.sev)
          ),
          React.createElement("td", null, React.createElement("span", {className:"field-name"}, a.alert)),
          React.createElement("td", {className:"muted", style:{fontFamily:"JetBrains Mono, monospace", fontSize:10.5}}, a.trigger),
          React.createElement("td", {className:"muted", style:{fontSize:10.5}}, a.inputs),
          React.createElement("td", {className:"muted", style:{fontSize:10.5}}, a.owner),
          React.createElement("td", {className:"muted", style:{fontSize:10.5}}, a.action)
        ))
      )
    )
  );
}
window.AlertDriversSection = AlertDriversSection;
