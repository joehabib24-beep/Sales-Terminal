/* =========================================================================
   MULTI-STEP GUIDED TOUR — spotlight, keyboard nav, route-aware steps
   Start: GUIDE popover, or window.startGuidedTour()
   Done key: bump version in GUIDED_TOUR_DONE_KEY when steps change materially.
   ========================================================================= */

const {
  useState: useStateGT,
  useEffect: useEffectGT,
  useLayoutEffect: useLayoutEffectGT,
  useCallback: useCallbackGT,
  useRef: useRefGT,
  useMemo: useMemoGT,
} = React;

const GUIDED_TOUR_DONE_KEY = "rcr_guided_tour_v3_done";

const GUIDED_TOUR_STEPS_RAW = [
  {
    id: "top-bar",
    title: "Workspace tabs",
    body: "Switch major areas from here—Dashboard, Pipeline, Forecast, People, and more. Click a group head to jump to its default tab, or open the caret to pick a specific screen.",
    targetSelector: '[data-tour="top-bar"]',
    ensureView: "any",
    placement: "bottom",
  },
  {
    id: "launchpad",
    title: "Launchpad",
    body: "Press ⌘K (or tap ⌘ LAUNCH on the dock) to open this palette. Use ⌘⇧M anytime for Mass manage. Search deals, accounts, or reps; jump to a view; or queue manager check-ins on red flags.",
    targetSelector: '[data-tour="launchpad-palette"]',
    ensureView: "any",
    placement: "top",
  },
  {
    id: "ask",
    title: "ASK — Claude",
    body: "Open the AI bar with ⌘J or ASK when you want drafting, summarization, or a second opinion on the screen you are looking at. It uses the current route as context.",
    targetSelector: '[data-tour="ask-claude"]',
    ensureView: "any",
    placement: "top",
    requiresAsk: true,
  },
  {
    id: "alerts",
    title: "ALERTS inbox",
    body: "Critical and warning items land here. The pill shows a count when something needs eyes—click to triage without losing your place.",
    targetSelector: '[data-tour="alerts-inbox"]',
    ensureView: "any",
    placement: "top",
  },
  {
    id: "intro",
    title: "INTRO",
    body: "Replay the cinematic product intro anytime—useful for onboarding a teammate or refreshing how Orbit ties scoring, alerts, and War Room together.",
    targetSelector: '[data-tour="intro"]',
    ensureView: "any",
    placement: "top",
  },
  {
    id: "hub-funnel",
    title: "Funnel / hub",
    body: "Open the intent wheel—the clockwise snapshot from marketing through renewals. This is your home for timeframe, pulse, and jumping into a lane.",
    targetSelector: '[data-tour="hub-funnel"]',
    ensureView: "hub",
    placement: "top",
  },
  {
    id: "hub-orbit",
    title: "Intent wheel",
    body: "Each card is a stage of the revenue engine. Hover for a quick read; click a card to open lane metrics.",
    targetSelector: '[data-tour="hub-orbit"]',
    ensureView: "hub",
    placement: "bottom",
  },
  {
    id: "hub-node",
    title: "A hub lane",
    body: "Lanes summarize health for that part of the funnel. Open one when you want the drill-down metrics panel—then step through KPIs tied to that slice of the business.",
    targetSelector: '[data-tour="hub-orbit-node"]',
    ensureView: "hub",
    placement: "bottom",
  },
  {
    id: "timeframe",
    title: "Timeframe",
    body: "Set Period, Length, and Pace in the center arc—this choice ripples through every lane and the pulse rail.",
    targetSelector: '[data-tour="timeframe-arc"]',
    ensureView: "hub",
    placement: "bottom",
  },
  {
    id: "hub-watch",
    title: "Watch rail",
    body: "When watch items exist, they stack here for fast action. Click one to jump straight to the lane or issue—great for a daily stand-up or pipeline review opener.",
    targetSelector: '[data-tour="hub-watch-rail"]',
    ensureView: "hub",
    placement: "left",
  },
  {
    id: "right-rail",
    title: "Right sidebar",
    body: "Quick launch tiles, critical alerts, this-week closes, and watch-list previews stay pinned here so you can drill without leaving your current screen.",
    targetSelector: '[data-tour="right-sidebar"]',
    ensureView: "dash",
    placement: "left",
    requiresSidebar: true,
  },
  {
    id: "dash-kpis",
    title: "Dashboard KPIs",
    body: "Your morning scoreboard row—pipeline, commit, cycle, and problem zones. Look for ↗ on a metric to open the underlying drill; start here before deeper tabs.",
    targetSelector: '[data-tour="dash-kpis"]',
    ensureView: "dash",
    placement: "bottom",
  },
  {
    id: "territory",
    title: "Territory & capacity",
    body: "Plan account ownership and utilization: drag accounts between reps, watch overload signals, and export a plan when you are ready to hand changes back to CRM.",
    targetSelector: '[data-tour="territory-planner"]',
    ensureView: "territory",
    placement: "bottom",
  },
];

function filterTourSteps(tweaks) {
  return GUIDED_TOUR_STEPS_RAW.filter((s) => {
    if (s.requiresAsk && tweaks && tweaks.featAskClaude === false) return false;
    if (s.requiresSidebar && tweaks && tweaks.showSidebar === false) return false;
    return true;
  });
}

function dispatchTourState() {
  try {
    window.dispatchEvent(new Event("rcr-guided-tour-state"));
  } catch (e) {}
}

function markTourDone() {
  try {
    localStorage.setItem(GUIDED_TOUR_DONE_KEY, "1");
  } catch (e) {}
  dispatchTourState();
}

function applyEnsureView(view, ctx) {
  const { hubOpen, setRoute, leaveHubToRoute, openHubOverlay } = ctx;
  if (view === "any") return;
  if (view === "hub") {
    if (!hubOpen) {
      if (openHubOverlay) openHubOverlay();
      else setRoute("home");
    }
    return;
  }
  if (view === "dash") {
    if (hubOpen) leaveHubToRoute("dash");
    else setRoute("dash");
    return;
  }
  if (view === "territory") {
    if (hubOpen) leaveHubToRoute("territory");
    else setRoute("territory");
  }
}

function SpotlightMask({ rect, pad }) {
  if (!rect) return null;
  const x = rect.left - pad;
  const y = rect.top - pad;
  const w = rect.width + pad * 2;
  const h = rect.height + pad * 2;
  const dim = "rgba(6,8,12,.78)";
  const z = 2147483640;
  const ringZ = z + 1;
  return (
    <>
      <div className="guided-tour-shade" style={{ position: "fixed", left: 0, top: 0, right: 0, height: Math.max(0, y), background: dim, zIndex: z }} aria-hidden />
      <div className="guided-tour-shade" style={{ position: "fixed", left: 0, top: y, width: Math.max(0, x), height: Math.max(0, h), background: dim, zIndex: z }} aria-hidden />
      <div
        className="guided-tour-shade"
        style={{ position: "fixed", left: x + w, top: y, right: 0, height: Math.max(0, h), background: dim, zIndex: z }}
        aria-hidden
      />
      <div className="guided-tour-shade" style={{ position: "fixed", left: 0, top: y + h, right: 0, bottom: 0, background: dim, zIndex: z }} aria-hidden />
      <div
        className="guided-tour-spotlight-ring"
        style={{
          position: "fixed",
          left: x,
          top: y,
          width: Math.max(0, w),
          height: Math.max(0, h),
          zIndex: ringZ,
          pointerEvents: "none",
        }}
        aria-hidden
      />
    </>
  );
}

function GuidedTourHost() {
  const {
    route,
    hubOpen,
    setRoute,
    leaveHubToRoute,
    openHubOverlay,
    setPalette,
    setAlerts,
    setAI,
    tweaks,
  } = window.useApp();

  if (!tweaks || tweaks.featGuidedTours === false) return null;

  const steps = useMemoGT(() => filterTourSteps(tweaks), [tweaks.featAskClaude, tweaks.showSidebar]);
  const [active, setActive] = useStateGT(false);
  const [stepIndex, setStepIndex] = useStateGT(0);
  const [rect, setRect] = useStateGT(null);
  const [tooltipPos, setTooltipPos] = useStateGT({ left: 16, top: 16 });
  const tooltipRef = useRefGT(null);
  const pendingNavRef = useRefGT(null);

  const closeModals = useCallbackGT(() => {
    try {
      setPalette(false);
      setAlerts(false);
      if (setAI && tweaks.featAskClaude !== false) setAI(false);
    } catch (e) {}
  }, [setPalette, setAlerts, setAI, tweaks.featAskClaude]);

  useEffectGT(() => {
    const onStart = (ev) => {
      closeModals();
      setStepIndex(ev && ev.detail && typeof ev.detail.fromStep === "number" ? ev.detail.fromStep : 0);
      setActive(true);
    };
    window.addEventListener("rcr-guided-tour-start", onStart);
    return () => window.removeEventListener("rcr-guided-tour-start", onStart);
  }, [closeModals]);

  const ctx = { hubOpen, setRoute, leaveHubToRoute, openHubOverlay };

  useEffectGT(() => {
    if (!active) return undefined;
    const step = steps[stepIndex];
    if (!step) return undefined;
    pendingNavRef.current = window.setTimeout(() => {
      applyEnsureView(step.ensureView, ctx);
    }, 0);
    const measureT = window.setTimeout(() => {
      const pad = 12;
      const el = document.querySelector(step.targetSelector);
      if (el) {
        try {
          el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
        } catch (e) {}
        const r = el.getBoundingClientRect();
        setRect({ left: r.left, top: r.top, width: r.width, height: r.height, pad });
      } else {
        setRect(null);
      }
    }, step.ensureView !== "any" ? 520 : 120);

    return () => {
      clearTimeout(pendingNavRef.current);
      clearTimeout(measureT);
    };
  }, [active, stepIndex, route, hubOpen, steps]);

  useLayoutEffectGT(() => {
    if (!active) return;
    const step = steps[stepIndex];
    if (!step) return;
    const el = document.querySelector(step.targetSelector);
    let r = null;
    if (el) {
      r = el.getBoundingClientRect();
      setRect({ left: r.left, top: r.top, width: r.width, height: r.height, pad: 12 });
    }
    const tip = tooltipRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tw = tip ? tip.offsetWidth : 320;
    const th = tip ? tip.offsetHeight : 180;
    const margin = 14;
    const placement = step.placement || "bottom";
    let left = margin;
    let top = margin;

    if (el && r && r.width > 0 && r.height > 0) {
      if (placement === "bottom") {
        left = Math.min(vw - tw - margin, Math.max(margin, r.left + r.width / 2 - tw / 2));
        top = Math.min(vh - th - margin, r.bottom + margin + 8);
      } else if (placement === "top") {
        left = Math.min(vw - tw - margin, Math.max(margin, r.left + r.width / 2 - tw / 2));
        top = Math.max(margin, r.top - th - margin - 8);
      } else if (placement === "right") {
        left = Math.min(vw - tw - margin, r.right + margin + 8);
        top = Math.min(vh - th - margin, Math.max(margin, r.top + r.height / 2 - th / 2));
      } else if (placement === "left") {
        left = Math.max(margin, r.left - tw - margin - 8);
        top = Math.min(vh - th - margin, Math.max(margin, r.top + r.height / 2 - th / 2));
      }
    } else {
      left = Math.max(margin, (vw - tw) / 2);
      top = Math.max(margin, (vh - th) / 2);
    }
    setTooltipPos({ left, top });
  }, [active, stepIndex, rect, steps]);

  useEffectGT(() => {
    if (!active) return undefined;
    const onResize = () => {
      const step = steps[stepIndex];
      if (!step) return;
      const el = document.querySelector(step.targetSelector);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ left: r.left, top: r.top, width: r.width, height: r.height, pad: 12 });
      }
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [active, stepIndex, steps]);

  useEffectGT(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      e.preventDefault();
      e.stopPropagation();
      if (window.confirm("End the guided tour?")) {
        setActive(false);
        setRect(null);
        markTourDone();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [active]);

  const endTour = (markDone) => {
    setActive(false);
    setRect(null);
    if (markDone) markTourDone();
    else dispatchTourState();
  };

  const onNext = () => {
    if (stepIndex >= steps.length - 1) endTour(true);
    else setStepIndex((i) => i + 1);
  };

  const onBack = () => {
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const onSkip = () => {
    if (window.confirm("Skip the rest of this tour? You can start it again anytime from GUIDE.")) endTour(true);
  };

  if (!active) return null;

  const step = steps[stepIndex];
  if (!step) {
    endTour(true);
    return null;
  }

  const pad = rect && rect.pad != null ? rect.pad : 12;
  const geoRect = rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;

  return (
    <div className="guided-tour-root" role="presentation">
      <SpotlightMask rect={geoRect} pad={pad} />
      <div
        ref={tooltipRef}
        className="guided-tour-tooltip"
        role="dialog"
        aria-modal="true"
        aria-label={"Tour: " + step.title}
        style={{ left: tooltipPos.left, top: tooltipPos.top }}
      >
        <div className="guided-tour-tooltip-h">
          <span className="guided-tour-eyebrow">GUIDED TOUR</span>
          <span className="guided-tour-step-num">
            {stepIndex + 1} / {steps.length}
          </span>
        </div>
        <div className="guided-tour-title">{step.title}</div>
        <p className="guided-tour-body">{step.body}</p>
        {!document.querySelector(step.targetSelector) && (
          <p className="guided-tour-missing">This highlight is not visible right now (try expanding a panel or enabling the right sidebar in Settings).</p>
        )}
        <div className="guided-tour-actions">
          <button type="button" className="guided-tour-btn" onClick={onSkip}>
            Skip tour
          </button>
          <div className="guided-tour-actions-mid">
            <button type="button" className="guided-tour-btn" onClick={onBack} disabled={stepIndex === 0}>
              Back
            </button>
            <button type="button" className="guided-tour-btn primary" onClick={onNext}>
              {stepIndex >= steps.length - 1 ? "Done" : "Next"}
            </button>
          </div>
        </div>
        <p className="guided-tour-hint">Esc asks to end the tour</p>
      </div>
    </div>
  );
}

function startGuidedTour(opts) {
  window.dispatchEvent(
    new CustomEvent("rcr-guided-tour-start", { detail: { fromStep: (opts && opts.fromStep) || 0 } })
  );
}

Object.assign(window, {
  GuidedTourHost,
  startGuidedTour,
  GUIDED_TOUR_DONE_KEY,
});
