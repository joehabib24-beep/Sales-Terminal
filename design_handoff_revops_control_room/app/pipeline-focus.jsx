/* =========================================================================
   PIPELINE FOCUS GAUGE
   Where should pipeline attention go RIGHT NOW given:
   - target for each future Q
   - typical cycle time for each stage to reach close
   - current stage-balance
   
   For Q+0 (this quarter): late-stage progression matters most
   For Q+1: mid-stage progression
   For Q+2,Q+3: top of funnel + sourcing
   
   Each Q gets a coverage gauge + a "best lever" advice.
   ========================================================================= */

const { useMemo: useMemoP } = React;

// Cycle time assumptions (days from stage → close)
const STAGE_CYCLE = {
  "Discovery":   140,
  "SQL":         100,
  "Proposal":    65,
  "Negotiation": 35,
  "Verbal":      15
};

function PipelineFocusGauge() {
  const { openPopout } = useApp();

  // Compute per-Q coverage based on current pipe by stage and how much can mature in time
  const analysis = useMemoP(() => {
    const TARGET_PER_Q = 13_500_000;
    const QUARTER_DAYS = 90;

    const open = window.RD.DEALS.filter(d => !d.stage.startsWith("Closed"));

    // Group by stage
    const byStage = {};
    Object.keys(STAGE_CYCLE).forEach(s => byStage[s] = []);
    open.forEach(d => { if (byStage[d.stage]) byStage[d.stage].push(d); });

    // Conversion rate by stage (probability ≈ historic close rate from that stage)
    const STAGE_CONV = { "Discovery": 0.12, "SQL": 0.24, "Proposal": 0.46, "Negotiation": 0.66, "Verbal": 0.86 };

    // For each future Q, compute:
    //  - what deals can MATURE into closed-won by end of Q given cycle time
    //  - apply conversion rate to get expected $
    //  - compare to target → coverage %
    //  - identify best lever (which stage needs more attention)
    const quarters = [];
    for (let q = 0; q < 4; q++) {
      const daysAvailable = QUARTER_DAYS * (q + 1);

      const stageContribs = Object.keys(STAGE_CYCLE).map(stage => {
        const cycle = STAGE_CYCLE[stage];
        // Can this stage's deals reach close within this Q window?
        // Fully if cycle ≤ daysAvailable; partially if cycle > daysAvailable but < daysAvailable + 90
        let reachFraction;
        if (cycle <= QUARTER_DAYS * q + 30) reachFraction = 0; // already should have closed before this Q
        else if (cycle <= daysAvailable) reachFraction = 1;
        else if (cycle <= daysAvailable + 90) reachFraction = 1 - (cycle - daysAvailable) / 90;
        else reachFraction = 0;

        const deals = byStage[stage] || [];
        const totalAmt = deals.reduce((s, d) => s+d.amount, 0);
        const eligible = totalAmt * reachFraction;
        const expected = eligible * STAGE_CONV[stage];

        return {
          stage,
          cycle,
          count: deals.length,
          totalAmt,
          eligible,
          reachFraction,
          expected
        };
      });

      // For Q+0, also include "sourced this Q" that can mature quickly (small)
      // Skip for simplicity

      const totalExpected = stageContribs.reduce((s, c) => s+c.expected, 0);
      const coverage = totalExpected / TARGET_PER_Q;

      // Best lever: the stage with the highest delta-per-effort impact for THIS quarter
      // (highest eligible × conv × room-to-grow)
      const levers = stageContribs.map(c => {
        return { ...c, lever: c.expected + (1 - c.reachFraction) * c.totalAmt * STAGE_CONV[c.stage] * 0.3 };
      });
      const bestLever = [...levers].sort((a,b) => b.lever - a.lever)[0];

      // Recommendation text
      const gap = TARGET_PER_Q - totalExpected;
      let advice, tone, actionLabel, drill;
      if (coverage >= 1.05) {
        tone = "up";
        advice = "Coverage healthy. Protect close-out cadence on " + (bestLever?.stage || "late stage") + " — risk is execution not pipeline.";
        actionLabel = "PROTECT CLOSE PATH";
        drill = "thisQuarter";
      } else if (coverage >= 0.85) {
        tone = "fl";
        advice = "Coverage thin. Highest-leverage move: accelerate " + bestLever.stage + " — " + bestLever.count + " deals worth " + window.RD.fmtMoneyShort(bestLever.totalAmt) + ". 1-stage advance recovers ~" + window.RD.fmtMoneyShort(bestLever.totalAmt * 0.18) + " of gap.";
        actionLabel = "ACCELERATE " + bestLever.stage.toUpperCase();
        drill = (typeof window !== "undefined" && window.DRILLS) ? window.DRILLS.byStage(bestLever.stage) : null;
      } else {
        tone = "dn";
        if (q === 0) {
          // Late Q gap — can only push existing late-stage
          advice = "Below 85% coverage with cycle constraints. Cannot source new pipe in time. Focus on closing Verbal/Negotiation deals + pulling Proposals forward. Gap " + window.RD.fmtMoneyShort(gap) + ".";
          actionLabel = "CLOSE LATE STAGE";
          drill = (typeof window !== "undefined" && window.DRILLS) ? window.DRILLS.byStage("Verbal") : null;
        } else {
          advice = "Gap " + window.RD.fmtMoneyShort(gap) + ". With " + Math.round(daysAvailable/30) + "mo runway, best lever: " + (bestLever?.stage || "top of funnel") + ". " +
                   (q >= 2 ? "Top-of-funnel sourcing is still in scope — accelerate demand-gen now." : "Mid-stage progression matters more than new pipe at this horizon.");
          actionLabel = "FIX SOURCING";
          drill = (typeof window !== "undefined" && window.DRILLS) ? window.DRILLS.byStage(bestLever?.stage || "SQL") : null;
        }
      }

      // Q label
      const qLabel = q === 0 ? "Q2 '26" : q === 1 ? "Q3 '26" : q === 2 ? "Q4 '26" : "Q1 '27";

      quarters.push({
        q, qLabel, totalExpected, target: TARGET_PER_Q, coverage,
        stageContribs, bestLever, advice, tone, actionLabel, drill,
        daysAvailable
      });
    }
    return quarters;
  }, []);

  return (
    <div className="pfg-wrap">
      <div className="pfg-head">
        <div>
          <div className="pfg-eyebrow">PIPELINE FOCUS · WHERE TO INVEST</div>
          <div className="pfg-title">Each quarter has different mature-in-time leverage</div>
          <div className="pfg-sub">cycle assumptions: Verbal 15d · Neg 35d · Prop 65d · SQL 100d · Disc 140d → close</div>
        </div>
        <span className="btn primary" onClick={() => openPopout({kind:"drill", preset:"openPipe"})}>SEE ALL OPEN PIPE ↗</span>
      </div>
      <div className="pfg-grid">
        {analysis.map(q => {
          const pct = Math.min(120, q.coverage * 100);
          return (
            <div key={q.q} className="pfg-q" onClick={() => {
              if (!q.drill) return;
              if (typeof q.drill === "string") openPopout({kind:"drill", preset: q.drill});
              else openPopout({kind:"drill", spec: q.drill});
            }}>
              <div className="pfg-q-h">
                <span className="pfg-q-label">{q.qLabel}</span>
                <span className="pfg-q-cycle">{Math.round(q.daysAvailable/30)}mo out</span>
              </div>
              <div className="pfg-needle">
                <div className="pfg-needle-target" style={{left:"100%"}}></div>
                <div className="pfg-needle-mark" style={{left: Math.min(100, pct) + "%"}}></div>
              </div>
              <div className="pfg-needle-foot">
                <span>0%</span>
                <span className="amber" style={{fontWeight:800}}>{Math.round(q.coverage*100)}%</span>
                <span>100% target</span>
              </div>
              <div className="pfg-stat-row"><span className="k">Maturable $</span><span className="v">{window.RD.fmtMoneyShort(q.totalExpected)}</span></div>
              <div className="pfg-stat-row"><span className="k">Target</span><span className="v">{window.RD.fmtMoneyShort(q.target)}</span></div>
              <div className="pfg-stat-row"><span className="k">Gap</span><span className={"v " + (q.coverage >= 1 ? "up" : "dn")}>{q.coverage >= 1 ? "+" : "−"}{window.RD.fmtMoneyShort(Math.abs(q.target - q.totalExpected))}</span></div>
              <div className={"pfg-advice tone-" + q.tone}>
                <div className="pfg-advice-h">{q.actionLabel} <span className="drill-chev-strong">↗</span></div>
                <div className="pfg-advice-body">{q.advice}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

Object.assign(window, { PipelineFocusGauge });
