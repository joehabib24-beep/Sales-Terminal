/* =========================================================================
   MANAGER BRIEFING — daily GTM pulse driven by scoring + problem zones
   ========================================================================= */

const { useState, useMemo } = React;

function ManagerBriefing() {
  const { openPopout, setRoute } = window.useApp();
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem("rcr_brief_dismiss") === "1"; } catch (e) { return false; }
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const onScoring = () => setTick(t => t + 1);
    window.addEventListener("rcr-scoring-change", onScoring);
    return () => window.removeEventListener("rcr-scoring-change", onScoring);
  }, []);

  const brief = useMemo(() => {
    if (!window.RD) return null;
    const pz = window.RD.problemZones || {};
    const cfg = window.getScoringConfig ? window.getScoringConfig() : null;
    const closing = window.RD.DEALS.filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && !d.stage.startsWith("Closed"));
    const commits = window.RD.DEALS.filter(d => d.forecast === "Commit" && !d.stage.startsWith("Closed"));
    const commitAmt = commits.reduce((s, d) => s + d.amount, 0);
    const atRisk = window.RD.DEALS.filter(d => window.isStalledDeal && window.isStalledDeal(d)).length;
    const cold = pz.coldReps || 0;
    const audit = window.getScoreAuditLog ? window.getScoreAuditLog() : [];
    const lastAudit = audit[0];
    const topPlay = window.RD.DEALS
      .filter(d => !d.stage.startsWith("Closed"))
      .map(d => ({ d, ai: window.buildDealAIScore ? window.buildDealAIScore(d, window.RD.findAccount(d.accountId), cfg) : { composite: 50 } }))
      .sort((a, b) => a.ai.composite - b.ai.composite)[0];
    return { pz, closing, commitAmt, atRisk, cold, lastAudit, topPlay };
  }, [tick]);

  if (dismissed || !brief) return null;

  const dismiss = () => {
    setDismissed(true);
    try { sessionStorage.setItem("rcr_brief_dismiss", "1"); } catch (e) {}
  };

  return (
    <div className="manager-brief">
      <div className="manager-brief-h">
        <span>MANAGER BRIEFING · TODAY</span>
        <span className="x" onClick={dismiss}>✕</span>
      </div>
      <div className="manager-brief-grid">
        <div className="manager-brief-cell" onClick={() => setRoute("forecast")}>
          <div className="k">Commit open</div>
          <div className="v">{window.RD.fmtMoneyShort(brief.commitAmt)}</div>
        </div>
        <div className="manager-brief-cell" onClick={() => openPopout({ kind: "drill", preset: "closingThisWeek" })}>
          <div className="k">Closing 7d</div>
          <div className="v fl">{brief.closing.length}</div>
        </div>
        <div className="manager-brief-cell problem" onClick={() => setRoute("deals")}>
          <div className="k">At-risk deals</div>
          <div className="v dn">{brief.atRisk}</div>
        </div>
        <div className="manager-brief-cell problem" onClick={() => openPopout({ kind: "problem", zone: "coldReps" })}>
          <div className="k">Cold reps</div>
          <div className="v dn">{brief.cold}</div>
        </div>
      </div>
      {brief.topPlay && (
        <div className="manager-brief-focus">
          <span className="dim">Lowest AI score (needs a play):</span>
          <b className="amber" style={{ cursor: "pointer" }} onClick={() => openPopout({ kind: "deal", id: brief.topPlay.d.id })}>
            {brief.topPlay.d.account}
          </b>
          <span className="dim"> · score {brief.topPlay.ai.composite}</span>
        </div>
      )}
      {brief.lastAudit && (
        <div className="dim" style={{ fontSize: 10, marginTop: 6 }}>
          Last scoring change: {brief.lastAudit.summary}
        </div>
      )}
    </div>
  );
}

Object.assign(window, { ManagerBriefing });
