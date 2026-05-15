/* =========================================================================
   MAIN — wires AppProvider + chrome + screens together
   ========================================================================= */

function ScreenRouter() {
  const { route, setRoute } = window.useApp();
  // expose for macros
  React.useEffect(() => { window.__setRoute = setRoute; }, [setRoute]);

  switch (route) {
    case "dash":      return <window.DashPage/>;
    case "deals":     return <window.DealsPage/>;
    case "forecast":  return <window.ForecastPage/>;
    case "reps":      return <window.RepsPage/>;
    case "coaching":  return <window.CoachingPage/>;
    case "territory": return <window.TerritoryPlannerPage/>;
    case "accounts":  return <window.AccountsPage/>;
    case "campaigns": return <window.CampaignsPage/>;
    case "renewals":  return <window.RenewalsPage/>;
    case "renewreview": return <window.RenewalReviewPage/>;
    case "marketing": return <window.MarketingPage/>;
    case "activity":  return <window.ActivityPage/>;
    case "admin":     return <window.AdminPage/>;
    case "snapshot":  return <window.SnapshotPage/>;
    case "cohorts":   return <window.CohortsPage/>;
    case "tmachine":  return <window.TimeMachinePage/>;
    case "warroom":   return <window.WarRoomPage/>;
    case "lifecycle": return <window.LifecyclePage/>;
    default:          return <window.DashPage/>;
  }
}

function App() {
  return (
    <window.AppProvider>
      <div className="term">
        <window.TopBar/>
        <div style={{overflow:"auto", background:"var(--bg)"}}>
          <ScreenRouter/>
        </div>
        <window.RightSidebar/>
        <window.StatusBar/>
      </div>
      <window.CommandPalette/>
      <window.AlertsInbox/>
      <window.AIBar/>
      <window.PopoutShell><window.PopoutContent/></window.PopoutShell>
      <window.TweaksPanelMount/>
      <window.HelpButton/>
    </window.AppProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App/>);
