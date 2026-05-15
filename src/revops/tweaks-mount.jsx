/* tweaks panel — refreshed: trading-floor amber + paper-mode-only theme switching,
   plus new creative toggles */
function TweaksPanelMount() {
  const { tweaks, setTweaks, route } = window.useApp();
  const [recording, setRecording] = React.useState(false);
  const [newName, setNewName] = React.useState("");

  const startRec = () => { setRecording(true); window.__macroBuffer = [{ kind:"route", id: route, ts: Date.now() }]; };
  const stopRec = () => {
    setRecording(false);
    if (!newName || !window.__macroBuffer || window.__macroBuffer.length < 1) return;
    const macros = [...(tweaks.macros || []), { name: newName, steps: window.__macroBuffer }];
    setTweaks({ macros });
    setNewName("");
  };
  const playMacro = (m) => {
    m.steps.forEach((s, i) => setTimeout(() => {
      if (s.kind === "route") window.__setRoute && window.__setRoute(s.id);
    }, i * 600));
  };

  React.useEffect(() => {
    if (recording && window.__macroBuffer) {
      window.__macroBuffer.push({ kind:"route", id: route, ts: Date.now() });
    }
  }, [route, recording]);

  return (
    <window.TweaksPanel title="TWEAKS · TERMINAL">

      <window.TweakSection title="MODE">
        <window.TweakRadio label="Display mode"
          options={[
            { value: "trading", label: "Trading" },
            { value: "mission", label: "Mission" },
            { value: "phosphor", label: "Phosphor" },
            { value: "paper", label: "Paper" },
          ]}
          value={window.resolveDisplayMode ? window.resolveDisplayMode(tweaks) : (tweaks.paper ? "paper" : "trading")}
          onChange={v => {
            setTweaks({ displayMode: v, paper: v === "paper" });
            try { localStorage.setItem("rcr_display_mode", v); } catch (e) {}
          }}/>
        <div style={{fontSize:10, color:"var(--dim)", lineHeight:1.5, marginTop:4}}>
          Same as the <b>Display</b> menu in the top bar — four skins for different audiences and printouts.
        </div>
      </window.TweakSection>

      <window.TweakSection title="LAYOUT">
        <window.TweakRadio label="Density"
          options={[
            {value:"comfy",label:"Comfy"},
            {value:"compact",label:"Compact"},
            {value:"ultra",label:"Ultra"}
          ]}
          value={tweaks.density} onChange={v => setTweaks({density:v})}/>
        <window.TweakRadio label="Font system"
          options={[
            {value:"mono",label:"Mono"},
            {value:"hybrid",label:"Hybrid · Inter + Mono"}
          ]}
          value={tweaks.font} onChange={v => setTweaks({font:v})}/>
        <window.TweakToggle label="Right-rail sidebar (alerts · champions · quick-launch)" value={tweaks.showSidebar !== false} onChange={v=>setTweaks({showSidebar:v})}/>
        <window.TweakToggle label="Compact KPI strips (smaller cards everywhere)" value={tweaks.compactKpis} onChange={v=>setTweaks({compactKpis:v})}/>
      </window.TweakSection>

      <window.TweakSection title="VIBE">
        <window.TweakToggle label="CRT scanlines overlay" value={tweaks.scanlines} onChange={v=>setTweaks({scanlines:v})}/>
        <window.TweakToggle label="Glow on big numbers" value={tweaks.glow} onChange={v=>setTweaks({glow:v})}/>
        <window.TweakToggle label="Pulse problem zones (red flashing dots)" value={tweaks.redPulse} onChange={v=>setTweaks({redPulse:v})}/>
        <window.TweakSlider label="Ticker speed" min={120} max={900} step={30}
                            value={tweaks.tickerSpeed || 420}
                            onChange={v=>setTweaks({tickerSpeed: v})}
                            unit="s · slower →"/>
        <div style={{fontSize:10, color:"var(--dim)", lineHeight:1.5, marginTop:4}}>
          Lower = faster ticker. 420s ≈ 7-minute full loop, comfortable to read.
        </div>
      </window.TweakSection>

      <window.TweakSection title="MACROS">
        <div style={{fontSize:10, color:"var(--dim)", marginBottom:6, lineHeight:1.5}}>
          Record nav sequences to replay later. e.g. "morning check" jumps you through dash → forecast → renewals → warroom in order.
        </div>
        {!recording ? (
          <div style={{display:"flex", gap:6, marginBottom:6}}>
            <input value={newName} onChange={e=>setNewName(e.target.value)}
                   placeholder="macro name…"
                   style={{flex:1, background:"var(--panel-2)", border:"1px solid var(--hair-2)", color:"var(--text)", padding:"4px 8px", fontFamily:"inherit", fontSize:11}}/>
            <span className="btn" onClick={() => newName && startRec()}>● REC</span>
          </div>
        ) : (
          <div style={{display:"flex", gap:6, marginBottom:6, alignItems:"center"}}>
            <span className="blink" style={{color:"var(--red)", fontSize:11, fontWeight:700}}>● RECORDING · {window.__macroBuffer ? window.__macroBuffer.length : 0} steps</span>
            <span className="btn primary" style={{marginLeft:"auto"}} onClick={stopRec}>STOP & SAVE</span>
          </div>
        )}
        {(tweaks.macros || []).length === 0 && <div style={{fontSize:10, color:"var(--dim)", fontStyle:"italic"}}>no macros saved</div>}
        {(tweaks.macros || []).map((m, i) => (
          <div key={i} style={{display:"flex", justifyContent:"space-between", padding:"4px 0", borderBottom:"1px solid var(--hair)", fontSize:11}}>
            <span><b>{m.name}</b> <span className="dim">· {m.steps.length} steps</span></span>
            <span style={{display:"flex", gap:6}}>
              <span className="btn" onClick={() => playMacro(m)}>▶</span>
              <span className="btn" onClick={() => setTweaks({macros: tweaks.macros.filter((_,j) => j!==i)})}>✕</span>
            </span>
          </div>
        ))}
      </window.TweakSection>

      <window.TweakSection title="GUIDED TOUR">
        <div style={{fontSize:10, color:"var(--dim)", lineHeight:1.5, marginBottom:6}}>
          New to Orbit? Hit the ? button bottom-right or trigger a guided tour for the current page below.
        </div>
        <span className="btn primary" onClick={() => {
          window.parent.postMessage({type:"__edit_mode_dismissed"}, "*");
          setTimeout(() => window.dispatchEvent(new CustomEvent("rcr-start-tour")), 100);
        }}>▶ START TOUR FOR CURRENT PAGE</span>
      </window.TweakSection>
    </window.TweaksPanel>
  );
}

Object.assign(window, { TweaksPanelMount });
