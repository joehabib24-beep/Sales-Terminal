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
import "./revops/orbit-logo.css";
import "./revops/orbit-logo.jsx";
import "./revops/launch-intro.css";
import "./revops/launch-intro.jsx";
import "./revops/home-hub.css";
import "./revops/home-hub.jsx";
import "./revops/launcher-fabs.jsx";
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
        <TopBar />
        {window.ScopeBanner && <window.ScopeBanner />}
        <div style={{ overflow: "auto", background: "var(--bg)" }}>
          <ScreenRouter />
        </div>
        <RightSidebar />
        <StatusBar />
      </div>
      <CommandPalette />
      <AlertsInbox />
      <AIBar />
      <PopoutShell>
        <PopoutContent />
      </PopoutShell>
      <TweaksPanelMount />
      <div className="app-bottom-right-dock">
        {window.GoFab && <window.GoFab />}
        {window.AskFab && <window.AskFab />}
        <HelpButton />
        {window.AlertsFab && <window.AlertsFab />}
      </div>
      <div className="app-bottom-left-dock">
        {window.IntroFab && <window.IntroFab />}
        {window.HomeHubFunnelFab && <window.HomeHubFunnelFab />}
      </div>
      {window.HomeHubOverlay && <window.HomeHubOverlay />}
      {window.OnboardingChecklist && <window.OnboardingChecklist />}
      {window.CelebrationToast && <window.CelebrationToast />}
    </AppProvider>
  );
}

createRoot(document.getElementById("root")).render(<App />);
