/* =========================================================================
   RIGHT SIDEBAR — Quick-launch + persistent alerts pane
   Like Gmail's right-edge app shelf. Always visible if showSidebar = true.
   ========================================================================= */

const { useState: useStateSB, useMemo: useMemoSB } = React;

function RightSidebar() {
  const { tweaks, setRoute, setAlerts, setPalette, setAI, openPopout } = window.useApp();
  if (!tweaks || tweaks.showSidebar === false) return null;

  // Pull live data
  const alerts = window.RD.ALERTS || [];
  const critAlerts = alerts.filter(a => a.sev === "CRIT").slice(0, 4);
  const warnAlerts = alerts.filter(a => a.sev === "WARN").slice(0, 3);

  // Champion leads — accounts with green health, multi-thread > 4, recent positive activity
  const championAccounts = useMemoSB(() => {
    const accts = window.RD.ACCOUNTS.filter(a => a.health === "GREEN");
    return accts
      .map(a => ({
        a,
        deals: window.RD.dealsForAccount(a.id),
        score: (window.RD.dealsForAccount(a.id).filter(d => !d.stage.startsWith("Closed")).length * 10) + (a.arr / 100000)
      }))
      .filter(x => x.deals.some(d => !d.stage.startsWith("Closed") && d.multiThread >= 4))
      .sort((a,b) => b.score - a.score)
      .slice(0, 3);
  }, []);

  // Closing-this-week
  const closingThisWeek = useMemoSB(() => {
    return window.RD.DEALS
      .filter(d => d.closeOffset >= 0 && d.closeOffset <= 7 && !d.stage.startsWith("Closed"))
      .sort((a,b) => a.closeOffset - b.closeOffset)
      .slice(0, 4);
  }, []);

  // Quick-launch counts
  const stalledCt = window.RD.problemZones?.stalled || 0;
  const churnCt = window.RD.problemZones?.churnRisk || 0;
  const coldRepCt = window.RD.problemZones?.coldReps || 0;
  const closingCt = closingThisWeek.length;

  return (
    <aside className="rcr-sidebar" data-tour="right-sidebar">
      <div className="rcr-side-h">
        <span>QUICK LAUNCH</span>
        <span className="dim" style={{fontWeight:600, letterSpacing:0}}>press {String.fromCharCode(0x2318)}K</span>
      </div>

      <div className="rcr-side-section">
        <div className="rcr-side-quick">
          <div className="rcr-side-quick-btn" onClick={() => setAlerts(true)}>
            <span className="ico">🔔</span>
            <span className="ct">{alerts.length}</span>
            <span>Alerts</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => setRoute("warroom")}>
            <span className="ico">★</span>
            <span className="ct">8</span>
            <span>War Room</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => openPopout({kind:"drill", preset:"closingThisWeek"})}>
            <span className="ico">⚡</span>
            <span className="ct">{closingCt}</span>
            <span>Closing 7d</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => openPopout({kind:"drill", preset:"stalled"})}>
            <span className="ico">⏸</span>
            <span className="ct">{stalledCt}</span>
            <span>Stalled</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => openPopout({kind:"drill", preset:"arrAtRisk"})}>
            <span className="ico">⚠</span>
            <span className="ct">{churnCt}</span>
            <span>Churn Risk</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => openPopout({kind:"problem", zone:"coldReps"})}>
            <span className="ico">❄</span>
            <span className="ct">{coldRepCt}</span>
            <span>Cold Reps</span>
          </div>
          <div className="rcr-side-quick-btn" onClick={() => setPalette(true)}>
            <span className="ico">⌘</span>
            <span className="ct">K</span>
            <span>Command</span>
          </div>
          {tweaks.featAskClaude !== false && (
          <div className="rcr-side-quick-btn" onClick={() => setAI(true)}>
            <span className="ico">✦</span>
            <span className="ct">AI</span>
            <span>Ask Claude</span>
          </div>
          )}
        </div>
      </div>

      {critAlerts.length > 0 && (
        <div className="rcr-side-section">
          <div className="rcr-side-section-h"><span>CRITICAL <span className="count">{critAlerts.length}</span></span><span className="dim" style={{cursor:"pointer"}} onClick={() => setAlerts(true)}>all ↗</span></div>
          {critAlerts.map(a => (
            <div key={a.id} className="rcr-side-item sev-crit" onClick={() => {
              if (a.targetType === "deal") openPopout({kind:"deal", id:a.targetId});
              if (a.targetType === "rep") openPopout({kind:"rep", id:a.targetId});
              if (a.targetType === "renewal") openPopout({kind:"renewal", id:a.targetId});
              if (a.targetType === "campaign") openPopout({kind:"campaign", id:a.targetId});
            }}>
              <span className="rcr-side-ico">⚠</span>
              <div className="rcr-side-body">
                <div className="rcr-side-title">{a.text.split(" · ")[0]}</div>
                <div className="rcr-side-meta">{a.text.split(" · ").slice(1).join(" · ")}</div>
              </div>
              <span className="rcr-side-ts">{a.ts}</span>
            </div>
          ))}
        </div>
      )}

      <div className="rcr-side-section">
        <div className="rcr-side-section-h"><span>CLOSING THIS WEEK <span className="count">{closingThisWeek.length}</span></span></div>
        {closingThisWeek.map(d => (
          <div key={d.id} className={"rcr-side-item " + (d.riskScore > 70 ? "sev-warn" : "sev-info")}
               onClick={() => openPopout({kind:"deal", id:d.id})}>
            <span className="rcr-side-ico">▸</span>
            <div className="rcr-side-body">
              <div className="rcr-side-title">{d.account}</div>
              <div className="rcr-side-meta">{window.RD.fmtMoneyShort(d.amount)} · {d.stage} · {d.owner.split(" ")[0]}</div>
            </div>
            <span className="rcr-side-ts">{d.closeOffset}d</span>
          </div>
        ))}
        {closingThisWeek.length === 0 && <div className="rcr-side-meta" style={{padding:"4px 12px"}}>nothing closing this week</div>}
      </div>

      {championAccounts.length > 0 && (
        <div className="rcr-side-section">
          <div className="rcr-side-section-h"><span>CHAMPION ACCOUNTS <span className="count">{championAccounts.length}</span></span></div>
          {championAccounts.map(x => (
            <div key={x.a.id} className="rcr-side-item sev-up" onClick={() => openPopout({kind:"account", id:x.a.id})}>
              <span className="rcr-side-ico">★</span>
              <div className="rcr-side-body">
                <div className="rcr-side-title">{x.a.name}</div>
                <div className="rcr-side-meta">{window.RD.fmtMoneyShort(x.a.arr)} ARR · {x.a.segment} · {x.deals.filter(d => !d.stage.startsWith("Closed")).length} open deals</div>
              </div>
              <span className="rcr-side-ts">{x.a.lastTouch}d</span>
            </div>
          ))}
        </div>
      )}

      {warnAlerts.length > 0 && (
        <div className="rcr-side-section">
          <div className="rcr-side-section-h"><span>WATCH <span className="count">{warnAlerts.length}</span></span><span className="dim" style={{cursor:"pointer"}} onClick={() => setAlerts(true)}>all ↗</span></div>
          {warnAlerts.map(a => (
            <div key={a.id} className="rcr-side-item sev-warn" onClick={() => {
              if (a.targetType === "deal") openPopout({kind:"deal", id:a.targetId});
              if (a.targetType === "rep") openPopout({kind:"rep", id:a.targetId});
              if (a.targetType === "renewal") openPopout({kind:"renewal", id:a.targetId});
              if (a.targetType === "campaign") openPopout({kind:"campaign", id:a.targetId});
            }}>
              <span className="rcr-side-ico">!</span>
              <div className="rcr-side-body">
                <div className="rcr-side-title">{a.text.split(" · ")[0]}</div>
                <div className="rcr-side-meta">{a.text.split(" · ").slice(1).join(" · ")}</div>
              </div>
              <span className="rcr-side-ts">{a.ts}</span>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}

window.RightSidebar = RightSidebar;
