/* =========================================================================
   ROLE SCOPE — role-based nav + persona (who you are) + data visibility
   ========================================================================= */

const ROLE_VIEWS = [
  {
    id: "cro",
    label: "CRO / Exec",
    short: "Exec",
    routes: ["home", "dash", "forecast", "warroom", "snapshot", "tmachine", "renewreview", "renewals", "territory"],
    hint: "Company roll-ups — all teams",
    requiresPersona: false,
    scopeMode: "all",
  },
  {
    id: "manager",
    label: "Sales Manager",
    short: "Manager",
    routes: ["dash", "deals", "reps", "coaching", "activity", "forecast", "snapshot"],
    hint: "Your team's pipeline and coaching",
    requiresPersona: "manager",
    scopeMode: "team",
  },
  {
    id: "ae",
    label: "Account Executive",
    short: "AE",
    routes: ["home", "deals", "accounts", "activity", "dash", "warroom"],
    hint: "Only your deals and accounts",
    requiresPersona: "rep",
    scopeMode: "self",
  },
  {
    id: "cs",
    label: "Customer Success",
    short: "CS",
    routes: ["home", "renewreview", "renewals", "accounts", "lifecycle", "dash"],
    hint: "Renewals and your accounts",
    requiresPersona: "rep",
    scopeMode: "self",
  },
  {
    id: "marketing",
    label: "Marketing / Demand",
    short: "Mktg",
    routes: ["home", "marketing", "campaigns", "lifecycle", "cohorts", "activity"],
    hint: "Funnel and campaigns — org view",
    requiresPersona: false,
    scopeMode: "all",
  },
  {
    id: "all",
    label: "Full platform",
    short: "All",
    routes: null,
    hint: "Every screen, every rep",
    requiresPersona: false,
    scopeMode: "all",
  },
];

const STORAGE_ROLE = "rcr_role";
const STORAGE_PERSONA = "rcr_persona";

function getRoleId() {
  try { return localStorage.getItem(STORAGE_ROLE) || "all"; } catch (e) { return "all"; }
}

function getPersonaId() {
  try { return localStorage.getItem(STORAGE_PERSONA) || ""; } catch (e) { return ""; }
}

function setRoleId(id) {
  try {
    localStorage.setItem(STORAGE_ROLE, id);
    localStorage.setItem("rcr_onboard_role", "1");
  } catch (e) {}
}

function setPersonaId(id) {
  try { localStorage.setItem(STORAGE_PERSONA, id || ""); } catch (e) {}
}

function getRoleDef(roleId) {
  return ROLE_VIEWS.find(r => r.id === roleId) || ROLE_VIEWS.find(r => r.id === "all");
}

function managerReps() {
  return window.RD.REPS.filter(r => r.isManager);
}

function repPersonaOptions() {
  return window.RD.REPS.filter(r => !r.isManager).sort((a, b) => a.name.localeCompare(b.name));
}

function defaultPersonaForRole(roleId) {
  const def = getRoleDef(roleId);
  if (!def || !def.requiresPersona) return "";
  if (def.requiresPersona === "manager") {
    const mgrs = managerReps();
    return mgrs[0] ? mgrs[0].id : "";
  }
  if (def.requiresPersona === "rep") {
    const reps = repPersonaOptions();
    return reps[0] ? reps[0].id : "";
  }
  return "";
}

function resolveScope(roleId, personaId) {
  const def = getRoleDef(roleId);
  const base = {
    roleId: roleId || "all",
    personaId: personaId || null,
    mode: "all",
    repIds: null,
    label: def ? def.label : "Full platform",
    showAggregates: true,
    maskOthers: false,
  };

  if (!def || def.scopeMode === "all" || roleId === "all") {
    return base;
  }

  if (def.scopeMode === "self" && personaId) {
    const rep = window.RD.findRep(personaId);
    if (!rep) return base;
    return {
      ...base,
      mode: "self",
      personaId,
      repIds: [personaId],
      label: rep.name,
      maskOthers: true,
    };
  }

  if (def.scopeMode === "team" && personaId) {
    const mgr = window.RD.findRep(personaId);
    if (!mgr) return base;
    const teamIds = window.RD.REPS
      .filter(r => r.managerId === personaId || r.id === personaId)
      .map(r => r.id);
    return {
      ...base,
      mode: "team",
      personaId,
      repIds: teamIds,
      label: mgr.name + " · " + teamIds.length + " reps",
      maskOthers: true,
    };
  }

  return base;
}

function getActiveScope() {
  return window.__RCR_SCOPE__ || resolveScope("all", null);
}

function repIdSet(scope) {
  if (!scope || !scope.repIds || scope.mode === "all") return null;
  return new Set(scope.repIds);
}

function canViewRepId(id, scope) {
  const s = scope || getActiveScope();
  const set = repIdSet(s);
  if (!set) return true;
  return set.has(id);
}

function canViewDeal(deal, scope) {
  const s = scope || getActiveScope();
  const set = repIdSet(s);
  if (!set || !deal) return true;
  return set.has(deal.ownerId);
}

function visibleReps(scope) {
  const s = scope || getActiveScope();
  const set = repIdSet(s);
  if (!set) return window.RD.REPS;
  return window.RD.REPS.filter(r => set.has(r.id));
}

function visibleDeals(scope) {
  const s = scope || getActiveScope();
  const set = repIdSet(s);
  if (!set) return window.RD.DEALS;
  return window.RD.DEALS.filter(d => set.has(d.ownerId));
}

function maskRepName(repOrName, scope) {
  const s = scope || getActiveScope();
  if (!s.maskOthers) return typeof repOrName === "string" ? repOrName : repOrName.name;
  const rep = typeof repOrName === "string"
    ? window.RD.findRep(repOrName) || { id: repOrName, name: repOrName }
    : repOrName;
  if (!rep) return "—";
  if (canViewRepId(rep.id, s)) return rep.name;
  const pod = rep.pod ? rep.pod.replace(/^Pod [A-G] — /, "") : "other team";
  return "Rep · " + pod;
}

function visibleRoutes(roleId) {
  const def = getRoleDef(roleId);
  if (!def || !def.routes) return null;
  return def.routes;
}

function isTabAllowed(tabId, roleId) {
  const routes = visibleRoutes(roleId);
  if (!routes) return true;
  return routes.includes(tabId);
}

function applyScopeToDocument(scope) {
  document.body.dataset.scopeMode = scope.mode || "all";
  document.body.dataset.scopeMask = scope.maskOthers ? "on" : "off";
}

function installRdScopeHelpers() {
  if (!window.RD || window.RD._scopeInstalled) return;
  window.RD.getScope = getActiveScope;
  window.RD.visibleReps = visibleReps;
  window.RD.visibleDeals = visibleDeals;
  window.RD.canViewRep = (id) => canViewRepId(id);
  window.RD.canViewDeal = (d) => canViewDeal(d);
  window.RD.maskRepName = maskRepName;
  window.RD._scopeInstalled = true;
}

function publishScope(roleId, personaId) {
  installRdScopeHelpers();
  let pid = personaId;
  const def = getRoleDef(roleId);
  if (def && def.requiresPersona && !pid) {
    pid = defaultPersonaForRole(roleId);
    setPersonaId(pid);
  }
  if (def && !def.requiresPersona) {
    pid = "";
    setPersonaId("");
  }
  const scope = resolveScope(roleId, pid);
  window.__RCR_SCOPE__ = scope;
  applyScopeToDocument(scope);
  try {
    window.dispatchEvent(new CustomEvent("rcr-scope-change", { detail: scope }));
  } catch (e) {}
  return scope;
}

function RolePicker() {
  const { route, setRoute, setScope } = window.useApp();
  const [open, setOpen] = useState(false);
  const [role, setRoleState] = useState(getRoleId);

  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".role-picker")) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const current = getRoleDef(role);

  const pick = (id) => {
    setRoleId(id);
    setRoleState(id);
    setOpen(false);
    const persona = defaultPersonaForRole(id);
    const scope = setScope ? setScope(id, persona) : publishScope(id, persona);
    const routes = visibleRoutes(id);
    if (routes && routes.length && !routes.includes(route)) {
      setRoute(routes.includes("home") ? "home" : routes[0]);
    }
  };

  return (
    <div className={"role-picker bar-group" + (open ? " expanded" : "")}>
      <div className="bar-group-head"
               onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
               title="Choose your job — controls which screens appear">
        <span className="bar-group-label">Role</span>
        <span className="bar-group-active">· {current.short}</span>
        <span className="bar-group-caret">{open ? "▴" : "▾"}</span>
      </div>
      {open && (
        <div className="bar-group-menu display-mode-menu">
          {ROLE_VIEWS.map(r => (
            <div key={r.id}
                 className={"bar-group-item display-mode-item" + (role === r.id ? " on" : "")}
                 onClick={() => pick(r.id)}>
              <span className="display-mode-item-text">
                <b>{r.label}</b>
                <span className="dim">{r.hint}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PersonaPicker() {
  const { scope, setScope, roleId } = window.useApp();
  const [open, setOpen] = useState(false);
  const def = getRoleDef(roleId || scope.roleId);

  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".persona-picker")) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  if (!def || !def.requiresPersona) return null;

  const options = def.requiresPersona === "manager"
    ? managerReps()
    : repPersonaOptions();

  const current = options.find(r => r.id === scope.personaId) || options[0];
  const label = def.requiresPersona === "manager" ? "You are" : "Signed in as";

  const pick = (id) => {
    setScope(roleId || scope.roleId, id);
    setOpen(false);
  };

  return (
    <div className={"persona-picker bar-group" + (open ? " expanded" : "")}>
      <div className="bar-group-head"
               onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
               title="Select yourself — limits which reps you can see">
        <span className="bar-group-label">{label}</span>
        <span className="bar-group-active">· {current ? current.name.split(" ")[0] : "—"}</span>
        <span className="bar-group-caret">{open ? "▴" : "▾"}</span>
      </div>
      {open && (
        <div className="bar-group-menu display-mode-menu persona-menu">
          {options.map(r => (
            <div key={r.id}
                 className={"bar-group-item display-mode-item" + (scope.personaId === r.id ? " on" : "")}
                 onClick={() => pick(r.id)}>
              <span className="display-mode-item-text">
                <b>{r.name}</b>
                <span className="dim">
                  {r.pod.replace(/^Pod [A-G] — /, "")}
                  {r.isManager ? " · manager" : ""}
                  {scope.mode === "team" && scope.repIds ? " · " + scope.repIds.length + " on team" : ""}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ScopeBanner() {
  const { scope } = window.useApp();
  if (!scope || scope.mode === "all") return null;
  return (
    <div className="scope-banner">
      <span>
        Viewing as <b>{scope.label}</b>
        {scope.mode === "team" ? " — team members only; company totals still shown where noted" : " — your numbers only; other reps are hidden"}
      </span>
    </div>
  );
}

Object.assign(window, {
  ROLE_VIEWS,
  getRoleId,
  getPersonaId,
  setRoleId,
  setPersonaId,
  getRoleDef,
  resolveScope,
  publishScope,
  visibleRoutes,
  isTabAllowed,
  RolePicker,
  PersonaPicker,
  ScopeBanner,
  canViewRepId,
  canViewDeal,
});
