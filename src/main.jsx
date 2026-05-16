import "./revops/globals.js";
import "./revops/terminal.css";
import "./revops/display-modes.css";
import "./revops/paper-theme.css";
import "./revops/screens.css";
import "./revops/new-surfaces.css";
import "./revops/new-screens.css";
import "./revops/popouts-rich.css";
import "./revops/additions.css";
import "./revops/product-extras.css";
import "./revops/integrations.css";
import "./revops/scoring-config.css";
import "./revops/orbit-brand.css";
import "./revops/orbit-logo.css";
import "./revops/orbit-logo.jsx";
import "./revops/launch-intro.css";
import "./revops/launch-intro.jsx";
import "./revops/telescope.css";
import "./revops/home-hub.css";
import "./revops/home-hub.jsx";
import "./revops/launcher-fabs.jsx";
import "./revops/mass-manage.jsx";
import "./revops/register.js";
import { createRoot } from "react-dom/client";

const { useEffect } = window.React;
const {
  AppProvider,
  TopBar,
  StatusBar,
  RightSidebar,
  CommandPalette,
  AlertsInbox,
  AIBar,
  PopoutShell,
  PopoutContent,
  TweaksPanelMount,
  HelpButton,
  useApp,
} = window;

/** Forward-outlook control — only while Orbit hub is open so it never stacks on dashboard chrome (e.g. WATCH). */
function TelescopeDock() {
  const { hubOpen, hubExiting } = useApp();
  if (!window.TelescopeFab) return null;
  if (!hubOpen || hubExiting) return null;
  return <window.TelescopeFab />;
}

function ScreenRouter() {
  const { route, hubOpen, hubBackdropRoute, setRoute } = useApp();
  useEffect(() => {
    window.__setRoute = setRoute;
  }, [setRoute]);

  const screenRoute = hubOpen ? hubBackdropRoute : route;

  switch (screenRoute) {
    case "home":
      return <window.DashPage />;
    case "dash":
      return <window.DashPage />;
    case "deals":
      return <window.DealsPage />;
    case "forecast":
      return <window.ForecastPage />;
    case "reps":
      return <window.RepsPage />;
    case "coaching":
      return <window.CoachingPage />;
    case "territory":
      return <window.TerritoryPlannerPage />;
    case "accounts":
      return <window.AccountsPage />;
    case "campaigns":
      return <window.CampaignsPage />;
    case "renewals":
      return <window.RenewalsPage />;
    case "renewreview":
      return <window.RenewalReviewPage />;
    case "marketing":
      return <window.MarketingPage />;
    case "activity":
      return <window.ActivityPage />;
    case "admin":
      return <window.AdminPage />;
    case "settings":
      return <window.SettingsPage />;
    case "snapshot":
      return <window.SnapshotPage />;
    case "cohorts":
      return <window.CohortsPage />;
    case "tmachine":
      return <window.TimeMachinePage />;
    case "warroom":
      return <window.WarRoomPage />;
    case "lifecycle":
      return <window.LifecyclePage />;
    default:
      return <window.DashPage />;
  }
}

function App() {
  return (
    <AppProvider>
      {window.LaunchIntroHost && <window.LaunchIntroHost />}
      <div className="term">
        <div className="term-top">
          <TopBar />
          {window.ScopeBanner && <window.ScopeBanner />}
        </div>
        <div className="app-main-scroll" style={{ overflow: "auto", background: "var(--bg)" }}>
          <ScreenRouter />
        </div>
        <RightSidebar />
        <StatusBar />
      </div>
      <CommandPalette />
      <AlertsInbox />
      {window.MassManagePanel && <window.MassManagePanel />}
      <AIBar />
      <PopoutShell>
        <PopoutContent />
      </PopoutShell>
      <TweaksPanelMount />
      <div className="app-bottom-left-dock">
        {window.IntroFab && <window.IntroFab />}
        {window.HomeHubFunnelFab && <window.HomeHubFunnelFab />}
        {window.GoFab && <window.GoFab />}
        {window.AskFab && <window.AskFab />}
        {window.AlertsFab && <window.AlertsFab />}
        <HelpButton />
      </div>
      <div className="app-bottom-right-dock">
        <TelescopeDock />
      </div>
      {window.GuidedTourHost && <window.GuidedTourHost />}
      {window.AppDockReserveSync && <window.AppDockReserveSync />}
      {window.HomeHubOverlay && <window.HomeHubOverlay />}
      {window.OnboardingChecklist && <window.OnboardingChecklist />}
      {window.CelebrationToast && <window.CelebrationToast />}
    </AppProvider>
  );
}

createRoot(document.getElementById("root")).render(<App />);
