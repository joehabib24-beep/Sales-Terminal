/* =========================================================================
   DATA LAYER — Synthetic but plausible B2B SaaS RevOps fixtures
   200+ deals · 32 reps · 110 accounts · 14 campaigns · 80 renewals · alerts
   Deterministic via mulberry32 so every reload looks identical
   ========================================================================= */

(function () {
  // ---------- deterministic RNG ----------
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(7);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const between = (lo, hi) => lo + rand() * (hi - lo);
  const intBetween = (lo, hi) => Math.floor(between(lo, hi + 1));

  // ---------- vocabulary ----------
  const ACCOUNT_PREFIXES = [
    "Atlas","Northwind","Helix","Cirrus","Polar","Vector","Brightline","Quanta",
    "Meridian","Coastline","Stratos","Drift","Aurora","Beacon","Lumen","Nexus",
    "Onyx","Pivot","Ridge","Solstice","Tempo","Vantage","Wavelet","Zenith",
    "Apex","Bedrock","Cobalt","Delta","Ember","Fjord","Gravity","Halcyon",
    "Indigo","Juniper","Kelvin","Lattice","Magnet","Nimbus","Orbit","Prism",
    "Quartz","Riptide","Strata","Tundra","Umbra","Vellum","Wraith","Xenon",
    "Yarrow","Zephyr","Aether","Basalt","Cipher","Dune","Echo","Foundry",
    "Glint","Harbor","Ion","Jolt","Karst","Loft","Mast","Notch","Oasis",
    "Plume","Quill","Relay","Slate","Trove","Ursa","Vortex","Warden","Yield"
  ];
  const ACCOUNT_SUFFIXES = [
    "Logistics","Cargo","Freight","Transport","Routes","Fleet","Marine","Shipping",
    "Networks","Systems","Cloud","Labs","Robotics","AI","Health","Bio","Pharma",
    "Bank","Capital","Partners","Holdings","Industries","Materials","Energy",
    "Foods","Retail","Media","Studios","Games","Telecom","Mobility","Ventures",
    "Analytics","Security","Data","Compute","Storage","Insurance","Realty"
  ];
  const SEGMENTS = ["ENT","MM","SMB","ENT","MM","ENT"]; // weighted toward ENT/MM
  const REGIONS = ["NAMER","NAMER","NAMER","EMEA","EMEA","APAC","LATAM"];
  const VERTICALS = ["Logistics","Manufacturing","Healthcare","FinServ","Retail","Media","Tech","Energy","PubSec","Telecom"];
  const STAGES = ["Discovery","SQL","Proposal","Negotiation","Verbal","Closed Won","Closed Lost"];
  const STAGE_WEIGHTS = [22,28,18,14,6,7,5];
  const FORECAST_CAT = ["Pipeline","Best Case","Commit","Closed"];
  const RISK_LABELS = [
    "No activity 14d","Champion left","Procurement delay","Competitor in late","Pricing pushback",
    "Legal redlines stuck","Security review","Budget freeze","Multi-thread weak","Slipped twice",
    "Verbal but no PO","Sponsor unresponsive","Decision pushed","Contract under review"
  ];
  const CAMPAIGN_NAMES = [
    "Q2 Launch — AI Agents","Outbound — Logistics ICP","Webinar — Forecasting 101",
    "Field — RevOps Summit NYC","Partner — AWS co-sell","Content — Pipeline Hygiene Guide",
    "Paid — LinkedIn ABM","SDR — Whale Tier-1","Field — Dreamforce booth",
    "Email — Renewal nurture","Webinar — CRO Roundtable","Outbound — FinServ ICP",
    "Paid — Google ICP","Partner — Snowflake co-sell"
  ];
  const CAMPAIGN_TYPES = ["Inbound","Outbound","Field","Partner","Paid","Content","Email"];
  const FIRST = ["Sasha","Jordan","Priya","Marco","Lin","Devon","Naomi","Theo","Camila","Wes","Ava","Reza","Mira","Elliot","Yuki","Ahmad","Greta","Ben","Iris","Nikhil","Soren","Tasha","Quinn","Rafael","Hana","Casey","Vera","Otis","Lila","Mateo","Faye","Sam"];
  const LAST = ["Webb","Park","Rao","Diaz","Chen","Ortiz","Olsen","Patel","Singh","Kahn","Mori","Vance","Reed","Ito","Frye","Khan","Sato","Hale","Lee","Ng","Cole","Beck","Yu","Brand","Cruz","Ruiz","Han","Kim","Tran"];
  const POD_NAMES = ["Pod A — NAM ENT","Pod B — NAM MM","Pod C — EMEA ENT","Pod D — APAC","Pod E — LATAM","Pod F — Velocity","Pod G — Whales"];

  // ---------- helpers ----------
  function weightedPick(items, weights) {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }
  function dateOffset(days) {
    const d = new Date(2026, 4, 1); // anchor: May 1 2026
    d.setDate(d.getDate() + days);
    return d;
  }
  function fmtDate(d) {
    const m = ("" + (d.getMonth() + 1)).padStart(2, "0");
    const day = ("" + d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function fmtMoney(n) {
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
    return "$" + Math.round(n);
  }
  function fmtMoneyShort(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(1) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
    return "$" + Math.round(n);
  }

  // ---------- accounts ----------
  const ACCOUNTS = [];
  const accNames = new Set();
  while (ACCOUNTS.length < 110) {
    const name = pick(ACCOUNT_PREFIXES) + " " + pick(ACCOUNT_SUFFIXES);
    if (accNames.has(name)) continue;
    accNames.add(name);
    const seg = pick(SEGMENTS);
    const arr = seg === "ENT" ? intBetween(400, 4800) * 1000
              : seg === "MM" ? intBetween(80, 700) * 1000
              : intBetween(15, 90) * 1000;
    ACCOUNTS.push({
      id: "ACC-" + (1000 + ACCOUNTS.length),
      name,
      segment: seg,
      region: pick(REGIONS),
      vertical: pick(VERTICALS),
      arr,
      health: weightedPick(["GREEN","YELLOW","RED"], [60, 28, 12]),
      tenure: intBetween(1, 7), // years
      productCount: intBetween(1, 5),
      employees: seg === "ENT" ? intBetween(1500, 80000) : seg === "MM" ? intBetween(200, 1500) : intBetween(20, 200),
      lastTouch: intBetween(0, 30), // days ago
      logo: name.split(" ").map(w => w[0]).join("").slice(0, 2)
    });
  }

  // ---------- reps ----------
  const REPS = [];
  const repNames = new Set();
  while (REPS.length < 32) {
    const name = pick(FIRST) + " " + pick(LAST);
    if (repNames.has(name)) continue;
    repNames.add(name);
    const tenure = between(0.2, 6);
    const ramped = tenure > 0.75;
    const quotaQ = (ramped ? intBetween(700, 1400) : intBetween(300, 700)) * 1000;
    const att = ramped ? between(0.4, 1.5) : between(0.1, 0.7);
    REPS.push({
      id: "REP-" + (100 + REPS.length),
      name,
      handle: (name.split(" ")[0][0] + "." + name.split(" ")[1]).toLowerCase(),
      pod: pick(POD_NAMES),
      region: pick(REGIONS),
      segment: pick(["ENT","MM","SMB"]),
      tenure: +tenure.toFixed(1),
      ramped,
      quotaQ,
      attainmentQ: +att.toFixed(2),
      closedQ: Math.round(quotaQ * att),
      pipelineCoverage: +between(1.4, 5.2).toFixed(1),
      cycleAvg: intBetween(28, 110),
      winRate: +between(0.12, 0.42).toFixed(2),
      activitiesWk: intBetween(35, 220),
      meetingsWk: intBetween(2, 18),
      lastWonDays: intBetween(0, 60)
    });
  }

  // Managers: one lead per pod; team members inherit managerId
  POD_NAMES.forEach((pod) => {
    const team = REPS.filter(r => r.pod === pod);
    if (!team.length) return;
    const mgr = team.slice().sort((a, b) =>
      (b.ramped - a.ramped) || (b.attainmentQ - a.attainmentQ) || (b.tenure - a.tenure)
    )[0];
    mgr.isManager = true;
    team.forEach(r => { r.managerId = mgr.id; });
  });

  // ---------- deals ----------
  const DEALS = [];
  for (let i = 0; i < 220; i++) {
    const acct = ACCOUNTS[Math.floor(rand() * ACCOUNTS.length)];
    const owner = REPS[Math.floor(rand() * REPS.length)];
    const stage = weightedPick(STAGES, STAGE_WEIGHTS);
    const isClosed = stage.startsWith("Closed");
    const isWon = stage === "Closed Won";

    const baseAmt = acct.segment === "ENT" ? intBetween(120, 2200) * 1000
                 : acct.segment === "MM" ? intBetween(35, 320) * 1000
                 : intBetween(8, 60) * 1000;
    const amount = baseAmt;

    // close date depends on stage
    let closeOffset;
    if (isClosed) closeOffset = -intBetween(1, 80);
    else if (stage === "Verbal") closeOffset = intBetween(2, 18);
    else if (stage === "Negotiation") closeOffset = intBetween(8, 35);
    else if (stage === "Proposal") closeOffset = intBetween(15, 60);
    else if (stage === "SQL") closeOffset = intBetween(30, 100);
    else closeOffset = intBetween(45, 140);
    const closeDate = dateOffset(closeOffset);

    const ageDays = intBetween(8, 220);
    const stageAge = intBetween(2, Math.min(80, ageDays));
    const stalled = !isClosed && stageAge > 35;

    const probs = { "Discovery": 0.10, "SQL": 0.22, "Proposal": 0.45, "Negotiation": 0.65, "Verbal": 0.85, "Closed Won": 1.0, "Closed Lost": 0.0 };
    const probability = probs[stage];

    let forecast;
    if (isWon) forecast = "Closed";
    else if (stage === "Closed Lost") forecast = "Pipeline";
    else if (stage === "Verbal") forecast = "Commit";
    else if (stage === "Negotiation") forecast = rand() > 0.4 ? "Commit" : "Best Case";
    else if (stage === "Proposal") forecast = rand() > 0.5 ? "Best Case" : "Pipeline";
    else forecast = "Pipeline";

    // risk score
    const riskFactors = [];
    if (stalled) riskFactors.push(pick(RISK_LABELS));
    if (closeOffset > 0 && closeOffset < 14 && stage !== "Verbal" && stage !== "Negotiation") riskFactors.push("Late stage for close date");
    if (stage === "Negotiation" && stageAge > 25) riskFactors.push("Negotiation drift");
    if (rand() > 0.78 && !isClosed) riskFactors.push(pick(RISK_LABELS));

    let riskScore;
    if (isClosed) riskScore = 0;
    else riskScore = Math.min(99, Math.round(stageAge * 1.4 + (riskFactors.length * 18) + (closeOffset < 7 && stage === "Proposal" ? 30 : 0) + intBetween(0, 15)));

    const slippedQ = !isClosed && rand() > 0.82;
    if (slippedQ) riskFactors.push("Slipped from previous Q");

    DEALS.push({
      id: "OPP-" + (4000 + i),
      name: acct.name + " — " + pick(["Platform","Renewal+Expansion","NEW SaaS","Upgrade","Multi-year","Pilot","Enterprise","Add-on Seats","API Tier"]),
      account: acct.name,
      accountId: acct.id,
      segment: acct.segment,
      region: acct.region,
      vertical: acct.vertical,
      owner: owner.name,
      ownerId: owner.id,
      pod: owner.pod,
      stage,
      forecast,
      amount,
      probability,
      closeDate: fmtDate(closeDate),
      closeOffset,
      ageDays,
      stageAge,
      createdAt: fmtDate(dateOffset(-ageDays)),
      lastActivity: isClosed ? intBetween(5, 60) : intBetween(0, Math.min(40, stageAge)),
      nextStep: isClosed ? "—" : pick(["Procurement review","Tech eval kickoff","Legal redlines","Pricing call","Champion sync","Demo for VP","Security questionnaire","ROI sign-off","Multi-thread w/ CFO"]),
      riskScore,
      riskFactors,
      slippedQ,
      multiThread: intBetween(1, 7),
      meetings: intBetween(2, 18),
      emails: intBetween(8, 80),
      campaign: pick(CAMPAIGN_NAMES),
      competitor: rand() > 0.6 ? pick(["Salesforce","HubSpot","Gong","Clari","Outreach","In-house","No decision","Workday","Microsoft"]) : null,
      products: ["Core"].concat(rand() > 0.6 ? ["Forecast"] : []).concat(rand() > 0.75 ? ["Coach"] : []).concat(rand() > 0.85 ? ["Engage"] : [])
    });
  }

  // ---------- campaigns ----------
  const CAMPAIGNS = CAMPAIGN_NAMES.map((name, i) => {
    const spend = intBetween(8, 320) * 1000;
    const leads = intBetween(80, 4200);
    const mqls = Math.round(leads * between(0.18, 0.45));
    const sqls = Math.round(mqls * between(0.22, 0.55));
    const oppsAmt = sqls * intBetween(40, 180) * 1000;
    const wonAmt = Math.round(oppsAmt * between(0.06, 0.32));
    const cac = wonAmt > 0 ? Math.round(spend / Math.max(1, Math.round(wonAmt / 100000))) : spend;
    return {
      id: "CAM-" + (50 + i),
      name,
      type: pick(CAMPAIGN_TYPES),
      status: weightedPick(["Active","Active","Active","Paused","Ended"], [3,3,3,1,1]),
      ownerName: pick(FIRST) + " " + pick(LAST),
      spend,
      leads,
      mqls,
      sqls,
      oppsCount: sqls,
      oppsAmt,
      wonAmt,
      pipelineRatio: +(oppsAmt / spend).toFixed(2),
      cac,
      ageDays: intBetween(14, 180),
      target: spend * intBetween(3, 12)
    };
  });

  // ---------- renewals ----------
  const renewalAccounts = ACCOUNTS.slice().sort(() => rand() - 0.5).slice(0, 80);
  const RENEWALS = renewalAccounts.map((a, i) => {
    const offset = intBetween(-30, 240); // some past, most upcoming
    const date = dateOffset(offset);
    const usageDelta = +between(-0.6, 0.4).toFixed(2);
    const npsTrend = pick(["▲","▼","—","—"]);
    const supportTickets = intBetween(0, 28);
    const exec = intBetween(0, 8);

    let churnSig = 0;
    if (usageDelta < -0.2) churnSig += 30;
    if (a.health === "RED") churnSig += 25;
    if (a.health === "YELLOW") churnSig += 12;
    if (a.lastTouch > 21) churnSig += 15;
    if (supportTickets > 12) churnSig += 14;
    if (exec === 0) churnSig += 10;
    if (npsTrend === "▼") churnSig += 12;
    churnSig = Math.min(99, churnSig + intBetween(0, 12));

    const flags = [];
    if (usageDelta < -0.2) flags.push("Usage ↓ " + Math.round(usageDelta * 100) + "%");
    if (a.lastTouch > 21) flags.push("No CSM touch " + a.lastTouch + "d");
    if (supportTickets > 12) flags.push(supportTickets + " tickets QTD");
    if (exec === 0) flags.push("No exec sponsor");
    if (npsTrend === "▼") flags.push("NPS declining");
    if (churnSig < 30 && flags.length === 0) flags.push("Healthy");

    return {
      id: "RNW-" + (200 + i),
      account: a.name,
      accountId: a.id,
      segment: a.segment,
      region: a.region,
      arr: a.arr,
      renewalDate: fmtDate(date),
      offset,
      csm: pick(FIRST) + " " + pick(LAST),
      usageDelta,
      npsTrend,
      supportTickets,
      execMeetings: exec,
      lastTouch: a.lastTouch,
      churnSig,
      flags,
      status: offset < 0 ? "Closed" : churnSig > 60 ? "At Risk" : churnSig > 30 ? "Watch" : "On Track",
      expansionAvail: a.productCount < 4
    };
  });

  // ---------- alerts (events feed) ----------
  const ALERTS = [];
  // High-risk deals
  DEALS.filter(d => d.riskScore > 70 && !d.stage.startsWith("Closed"))
    .slice(0, 12)
    .forEach((d, i) => {
      ALERTS.push({
        id: "ALT-" + ALERTS.length,
        sev: d.riskScore > 85 ? "CRIT" : "WARN",
        type: "DEAL",
        ts: intBetween(2, 220) + "m",
        text: d.account + " · " + d.stage + " · " + (d.riskFactors[0] || "high risk") + " · " + fmtMoney(d.amount),
        targetType: "deal",
        targetId: d.id
      });
    });
  // At-risk renewals
  RENEWALS.filter(r => r.churnSig > 65 && r.status !== "Closed").slice(0, 8).forEach(r => {
    ALERTS.push({
      id: "ALT-" + ALERTS.length,
      sev: r.churnSig > 80 ? "CRIT" : "WARN",
      type: "RNW",
      ts: intBetween(10, 600) + "m",
      text: r.account + " · churn-sig " + r.churnSig + " · " + r.flags[0] + " · " + fmtMoney(r.arr),
      targetType: "renewal",
      targetId: r.id
    });
  });
  // Rep underperformance
  REPS.filter(r => r.ramped && r.attainmentQ < 0.55).slice(0, 6).forEach(r => {
    ALERTS.push({
      id: "ALT-" + ALERTS.length,
      sev: "WARN",
      type: "REP",
      ts: intBetween(60, 800) + "m",
      text: r.name + " · att " + Math.round(r.attainmentQ * 100) + "% · cov " + r.pipelineCoverage + "× · " + r.lastWonDays + "d since won",
      targetType: "rep",
      targetId: r.id
    });
  });
  // Wins (informational)
  DEALS.filter(d => d.stage === "Closed Won").slice(0, 8).forEach(d => {
    ALERTS.push({
      id: "ALT-" + ALERTS.length,
      sev: "INFO",
      type: "WON",
      ts: intBetween(120, 2400) + "m",
      text: d.account + " · " + fmtMoney(d.amount) + " · " + d.owner,
      targetType: "deal",
      targetId: d.id
    });
  });
  // Campaign ROI flags
  CAMPAIGNS.filter(c => c.pipelineRatio < 3 && c.status === "Active").slice(0, 4).forEach(c => {
    ALERTS.push({
      id: "ALT-" + ALERTS.length,
      sev: "WARN",
      type: "CAM",
      ts: intBetween(800, 4000) + "m",
      text: c.name + " · pipe ratio " + c.pipelineRatio + "× · spent " + fmtMoney(c.spend),
      targetType: "campaign",
      targetId: c.id
    });
  });
  ALERTS.sort((a, b) => parseInt(a.ts) - parseInt(b.ts));

  // ---------- tape events (deal-change ticker) ----------
  const TAPE = [];
  DEALS.slice(0, 60).forEach(d => {
    const evt = weightedPick(["NEW","ADV","SLP","WON","LOST","RSK","RNW","EXP"], [4,5,3,2,1,2,2,1]);
    const delta = evt === "SLP" || evt === "LOST" || evt === "RSK"
      ? -Math.round(d.amount * between(0.2, 1))
      : Math.round(d.amount * between(0.3, 1));
    TAPE.push({
      evt,
      account: d.account,
      delta,
      detail: evt === "ADV" ? d.stage + " advance"
        : evt === "SLP" ? "stage slip"
        : evt === "RSK" ? (d.riskFactors[0] || "risk flag")
        : evt === "WON" ? d.owner
        : evt === "EXP" ? "+seat"
        : evt === "RNW" ? "renewed"
        : evt === "LOST" ? (d.competitor || "no decision")
        : d.stage,
      dealId: d.id
    });
  });

  // ---------- pipeline movement (period over period) ----------
  const stageBalance = STAGES.slice(0, 5).map(stage => {
    const inDeals = DEALS.filter(d => d.stage === stage && !d.stage.startsWith("Closed"));
    const totalAmt = inDeals.reduce((s, d) => s + d.amount, 0);
    const avgAge = inDeals.length ? Math.round(inDeals.reduce((s, d) => s + d.stageAge, 0) / inDeals.length) : 0;
    return {
      stage,
      count: inDeals.length,
      amount: totalAmt,
      avgAge,
      // deltas
      added: Math.round(totalAmt * between(0.08, 0.2)),
      removed: Math.round(totalAmt * between(0.05, 0.18)),
      slipped: Math.round(totalAmt * between(0.04, 0.14)),
      pulledIn: Math.round(totalAmt * between(0.03, 0.1))
    };
  });

  // ---------- export ----------
  window.RD = {
    DEALS, ACCOUNTS, REPS, CAMPAIGNS, RENEWALS, ALERTS, TAPE,
    STAGES, FORECAST_CAT, REGIONS, SEGMENTS, VERTICALS,
    stageBalance,
    // helpers
    fmtMoney, fmtMoneyShort, fmtDate,
    findDeal: (id) => DEALS.find(d => d.id === id),
    findAccount: (id) => ACCOUNTS.find(a => a.id === id),
    findRep: (id) => REPS.find(r => r.id === id),
    findCampaign: (id) => CAMPAIGNS.find(c => c.id === id),
    findRenewal: (id) => RENEWALS.find(r => r.id === id),
    dealsForAccount: (id) => DEALS.filter(d => d.accountId === id),
    dealsForRep: (id) => DEALS.filter(d => d.ownerId === id),
    // problem zones — recomputed from Admin scoring settings
    problemZones: {
      stalled: 0, slipped: 0, churnRisk: 0, coldReps: 0, lowROICampaigns: 0,
    },
  };

  if (window.computeProblemZones) {
    window.RD.problemZones = window.computeProblemZones();
  } else {
    window.RD.problemZones = {
      stalled: DEALS.filter(d => d.riskScore > 70 && !d.stage.startsWith("Closed")).length,
      slipped: DEALS.filter(d => d.slippedQ).length,
      churnRisk: RENEWALS.filter(r => r.churnSig > 65 && r.status !== "Closed").length,
      coldReps: REPS.filter(r => r.ramped && r.attainmentQ < 0.55).length,
      lowROICampaigns: CAMPAIGNS.filter(c => c.pipelineRatio < 3 && c.status === "Active").length,
    };
  }
  if (window.installScoringOnRd) window.installScoringOnRd();
  if (window.rebuildAlertsFromScoring) window.rebuildAlertsFromScoring();
  else if (window.captureEntityScores && window.saveScoreSnapshot) {
    window.saveScoreSnapshot(window.captureEntityScores());
  }
})();
