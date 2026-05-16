/* =========================================================================
   INTEGRATIONS — admin setup for CRM, marketing, and revenue intelligence
   ========================================================================= */

const INTEGRATION_CATALOG = [
  {
    id: "salesforce",
    name: "Salesforce",
    category: "CRM",
    blurb: "Opportunities, accounts, contacts, forecast categories, and stage history.",
    sync: ["Deals", "Accounts", "Reps", "Forecast snapshots"],
    fields: "OAuth 2.0 · REST / Bulk API",
  },
  {
    id: "hubspot",
    name: "HubSpot",
    category: "CRM",
    blurb: "Alternative CRM for SMB teams — deals, companies, and activities.",
    sync: ["Deals", "Accounts", "Activity"],
    fields: "Private app token",
  },
  {
    id: "marketo",
    name: "Marketo",
    category: "Marketing",
    blurb: "Campaigns, MQLs, program membership, and attribution.",
    sync: ["Campaigns", "Leads", "Lifecycle funnel"],
    fields: "REST API · Client ID + Secret",
  },
  {
    id: "pardot",
    name: "Pardot / Account Engagement",
    category: "Marketing",
    blurb: "B2B campaigns and scored leads when paired with Salesforce.",
    sync: ["Campaigns", "Leads"],
    fields: "Salesforce-connected app",
  },
  {
    id: "gong",
    name: "Gong",
    category: "Revenue intelligence",
    blurb: "Call transcripts, deal intelligence, and stakeholder sentiment.",
    sync: ["Activity", "Deal health", "Coaching signals"],
    fields: "API key · Webhook",
  },
  {
    id: "chorus",
    name: "Chorus (ZoomInfo)",
    category: "Revenue intelligence",
    blurb: "Conversation analytics and meeting outcomes.",
    sync: ["Activity", "Deal health"],
    fields: "API key",
  },
  {
    id: "outreach",
    name: "Outreach",
    category: "Sales engagement",
    blurb: "Sequences, email/call activity, and overdue steps.",
    sync: ["Activity", "Rep cadence"],
    fields: "OAuth · Sequences API",
  },
  {
    id: "salesloft",
    name: "Salesloft",
    category: "Sales engagement",
    blurb: "Cadence data, reply rates, and meeting booked metrics.",
    sync: ["Activity", "Rep cadence"],
    fields: "API key",
  },
  {
    id: "snowflake",
    name: "Snowflake",
    category: "Warehouse",
    blurb: "Optional analytics layer for snapshots, cohorts, and Time Machine history.",
    sync: ["Forecast snapshots", "Cohorts", "Custom metrics"],
    fields: "Account · Warehouse · Role",
  },
];

const INTEGRATIONS_STORAGE_KEY = "rcr_integrations";

function loadIntegrations() {
  try {
    const raw = localStorage.getItem(INTEGRATIONS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  const base = {};
  INTEGRATION_CATALOG.forEach(i => {
    base[i.id] = { status: "disconnected", instanceUrl: "", lastSync: null, syncMode: "hourly" };
  });
  return base;
}

function saveIntegrations(state) {
  try { localStorage.setItem(INTEGRATIONS_STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

function IntegrationsSetup() {
  const [state, setState] = useState(loadIntegrations);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ instanceUrl: "", apiKey: "", syncMode: "hourly" });

  const connected = INTEGRATION_CATALOG.filter(i => state[i.id]?.status === "connected").length;

  const openEdit = (id) => {
    const cur = state[id] || {};
    setEditing(id);
    setForm({
      instanceUrl: cur.instanceUrl || "",
      apiKey: cur.apiKey ? "••••••••" : "",
      syncMode: cur.syncMode || "hourly",
    });
  };

  const connect = () => {
    if (!editing) return;
    const next = {
      ...state,
      [editing]: {
        status: "connected",
        instanceUrl: form.instanceUrl,
        apiKey: form.apiKey && !form.apiKey.startsWith("••") ? form.apiKey : (state[editing]?.apiKey || "demo"),
        syncMode: form.syncMode,
        lastSync: new Date().toISOString(),
      },
    };
    setState(next);
    saveIntegrations(next);
    setEditing(null);
  };

  const disconnect = (id) => {
    const next = {
      ...state,
      [id]: { status: "disconnected", instanceUrl: "", apiKey: "", lastSync: null, syncMode: "hourly" },
    };
    setState(next);
    saveIntegrations(next);
  };

  const testSync = (id) => {
    const next = {
      ...state,
      [id]: { ...state[id], lastSync: new Date().toISOString(), lastStatus: "ok" },
    };
    setState(next);
    saveIntegrations(next);
  };

  const item = editing ? INTEGRATION_CATALOG.find(i => i.id === editing) : null;

  return (
    <div className="zone integrations-zone" style={{ margin: 8 }}>
      <div className="zone-h">
        <span>CONNECTED SYSTEMS</span>
        <span className="dim">{connected} of {INTEGRATION_CATALOG.length} connected · demo mode</span>
      </div>
      <div style={{ padding: "10px 14px", fontSize: 11, color: "var(--dim)", lineHeight: 1.55, borderBottom: "1px solid var(--hair)" }}>
        Wire your stack here before go-live. Credentials stay in your browser for this prototype — production would use a secure vault and server-side sync jobs.
      </div>
      <div className="integrations-grid">
        {INTEGRATION_CATALOG.map(integ => {
          const cfg = state[integ.id] || {};
          const on = cfg.status === "connected";
          return (
            <div key={integ.id} className={"integration-card" + (on ? " on" : "")}>
              <div className="integration-card-h">
                <b>{integ.name}</b>
                <span className="tag b">{integ.category}</span>
              </div>
              <p className="integration-blurb">{integ.blurb}</p>
              <div className="integration-sync dim">
                Syncs: {integ.sync.join(" · ")}
              </div>
              <div className="integration-meta dim">{integ.fields}</div>
              {on && cfg.lastSync && (
                <div className="integration-last dim">
                  Last sync {new Date(cfg.lastSync).toLocaleString()}
                </div>
              )}
              <div className="integration-actions">
                {on ? (
                  <>
                    <span className="btn" onClick={() => testSync(integ.id)}>TEST SYNC</span>
                    <span className="btn" onClick={() => openEdit(integ.id)}>EDIT</span>
                    <span className="btn danger" onClick={() => disconnect(integ.id)}>DISCONNECT</span>
                  </>
                ) : (
                  <span className="btn primary" onClick={() => openEdit(integ.id)}>CONNECT</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {item && (
        <div className="integration-modal-back" onMouseDown={() => setEditing(null)}>
          <div className="integration-modal" onMouseDown={e => e.stopPropagation()}>
            <div className="zone-h">
              <span>CONNECT · {item.name}</span>
              <span className="x" onClick={() => setEditing(null)}>✕</span>
            </div>
            <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, fontSize: 11 }}>
              <label>
                <span className="dim" style={{ display: "block", marginBottom: 4 }}>Instance URL</span>
                <input
                  value={form.instanceUrl}
                  onChange={e => setForm(f => ({ ...f, instanceUrl: e.target.value }))}
                  placeholder={item.id === "salesforce" ? "https://yourco.my.salesforce.com" : "https://…"}
                  style={integrationInputStyle}
                />
              </label>
              <label>
                <span className="dim" style={{ display: "block", marginBottom: 4 }}>API key / token</span>
                <input
                  type="password"
                  value={form.apiKey}
                  onChange={e => setForm(f => ({ ...f, apiKey: e.target.value }))}
                  placeholder="Paste token (stored locally for demo)"
                  style={integrationInputStyle}
                />
              </label>
              <label>
                <span className="dim" style={{ display: "block", marginBottom: 4 }}>Sync frequency</span>
                <select
                  value={form.syncMode}
                  onChange={e => setForm(f => ({ ...f, syncMode: e.target.value }))}
                  style={integrationInputStyle}
                >
                  <option value="realtime">Near real-time (webhook)</option>
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                </select>
              </label>
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                <span className="btn primary" onClick={connect}>SAVE & CONNECT</span>
                <span className="btn" onClick={() => setEditing(null)}>CANCEL</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const integrationInputStyle = {
  width: "100%",
  background: "var(--panel-2)",
  border: "1px solid var(--hair-2)",
  color: "var(--text)",
  padding: "6px 10px",
  fontFamily: "inherit",
  fontSize: 11,
};

Object.assign(window, { IntegrationsSetup, INTEGRATION_CATALOG, loadIntegrations });
