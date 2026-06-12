import { useState } from "react";
import { useStore } from "../store";
import { api } from "../api/client";

const SERVICES = ["tidal","qobuz","deezer","amazon","joox","netease","migu","kuwo","soundcloud","youtube","apple","pandora","flacdownloader"];
const LYRICS_PROVIDERS = ["lrclib","apple","amazon","musixmatch","spotify"];
const ENRICH_PROVIDERS = ["deezer","apple","qobuz","tidal","soundcloud"];
const QUALITY_OPTIONS  = ["LOSSLESS","HI_RES_LOSSLESS","DOLBY_ATMOS","HIGH","LOW"];

const tabs = [
  { id: "general",  label: "General",  icon: "⚙" },
  { id: "download", label: "Download", icon: "↓" },
  { id: "files",    label: "Files",    icon: "📁" },
  { id: "metadata", label: "Metadata", icon: "🏷" },
  { id: "status",   label: "Status",   icon: "📡" },
];

export function SettingsPanel() {
  const { settings, setSettings, profiles, setProfiles, addToast, healthResults, healthLoading, setHealthLoading } = useStore();
  const [activeTab, setActiveTab] = useState("general");
  const [dirty, setDirty] = useState(false);
  const [profileName, setProfileName] = useState("");

  function update(key, value) {
    setSettings({ ...settings, [key]: value });
    setDirty(true);
  }

  async function saveSettings() {
    try {
      await api.saveSettings(settings);
      addToast("Settings saved!", "success");
      setDirty(false);
    } catch (err) {
      addToast(`Save failed: ${err.message}`, "error");
    }
  }

  async function saveProfile() {
    const name = profileName.trim();
    if (!name) return;
    try {
      await api.saveProfile(name, settings);
      const list = await api.getProfiles();
      setProfiles(list);
      addToast(`Profile '${name}' saved!`, "success");
      setProfileName("");
    } catch (err) {
      addToast(`Profile save failed: ${err.message}`, "error");
    }
  }

  async function loadProfile(name) {
    try {
      const data = await api.loadProfile(name);
      setSettings({ ...settings, ...data });
      addToast(`Profile '${name}' loaded`, "info");
    } catch (err) {
      addToast(`Load failed: ${err.message}`, "error");
    }
  }

  async function deleteProfile(name) {
    try {
      await api.deleteProfile(name);
      setProfiles(profiles.filter((p) => p !== name));
      addToast(`Profile '${name}' deleted`, "info");
    } catch (err) {
      addToast(`Delete failed: ${err.message}`, "error");
    }
  }

  async function runHealthCheck() {
    setHealthLoading(true);
    await api.runHealthCheck(SERVICES);
    // results arrive via WebSocket
  }

  function ToggleRow({ label, sub, settingKey, defaultVal = false }) {
    return (
      <div className="toggle-row">
        <div className="toggle-info">
          <div className="toggle-title">{label}</div>
          {sub && <div className="toggle-subtitle">{sub}</div>}
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={settings[settingKey] ?? defaultVal}
            onChange={(e) => update(settingKey, e.target.checked)}
          />
          <span className="switch-slider" />
        </label>
      </div>
    );
  }

  return (
    <div className="settings-wrap">
      {/* Sidebar tabs */}
      <div className="settings-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`settings-tab-btn ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            <span>{t.icon}</span> {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="settings-content">
        {/* Save bar */}
        <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Settings</h2>
          {dirty && (
            <button className="btn btn-primary" onClick={saveSettings}>Save Changes</button>
          )}
        </div>

        {/* General */}
        <div className={`settings-section ${activeTab === "general" ? "active" : ""}`}>
          <div className="settings-group">
            <div className="settings-label">Audio Quality</div>
            <select className="select" value={settings.quality || "LOSSLESS"} onChange={(e) => update("quality", e.target.value)}>
              {QUALITY_OPTIONS.map((q) => <option key={q} value={q}>{q}</option>)}
            </select>
          </div>

          <ToggleRow label="Allow Fallback" sub="Try other providers if primary fails" settingKey="allow_fallback" defaultVal={true} />
          <ToggleRow label="First Artist Only" sub="Use only first artist in filename" settingKey="first_artist_only" />

          <div className="settings-group">
            <div className="settings-label">Max Retries per Track</div>
            <input
              className="input"
              type="number"
              min={0}
              max={10}
              value={settings.track_max_retries ?? 0}
              onChange={(e) => update("track_max_retries", +e.target.value)}
              style={{ width: 100 }}
            />
          </div>
        </div>

        {/* Download */}
        <div className={`settings-section ${activeTab === "download" ? "active" : ""}`}>
          <div className="settings-group">
            <div className="settings-label">Provider Priority</div>
            <div className="settings-desc">Drag to reorder · first = highest priority</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {(settings.services || ["deezer"]).map((s) => (
                <span key={s} className="status-badge info" style={{ cursor: "grab" }}>{s}</span>
              ))}
            </div>
            <select
              className="select"
              style={{ marginTop: 8 }}
              multiple
              size={5}
              value={settings.services || ["deezer"]}
              onChange={(e) => update("services", [...e.target.selectedOptions].map((o) => o.value))}
            >
              {SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="settings-group">
            <div className="settings-label">Profiles</div>
            <div className="flex gap-2" style={{ marginBottom: 8 }}>
              <input
                className="input"
                placeholder="Profile name…"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn btn-primary" onClick={saveProfile}>Save Profile</button>
            </div>
            {profiles.map((p) => (
              <div key={p} className="flex items-center justify-between" style={{ padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ fontWeight: 500 }}>{p}</span>
                <div className="flex gap-2">
                  <button className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => loadProfile(p)}>Load</button>
                  <button className="btn btn-danger" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => deleteProfile(p)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Files */}
        <div className={`settings-section ${activeTab === "files" ? "active" : ""}`}>
          <div className="settings-group">
            <div className="settings-label">Filename Format</div>
            <div className="settings-desc">Available: {"{title}"} {"{artist}"} {"{album}"} {"{year}"} {"{isrc}"} {"{track}"}</div>
            <input
              className="input"
              value={settings.filename_format || "{title} - {artist}"}
              onChange={(e) => update("filename_format", e.target.value)}
            />
          </div>

          <ToggleRow label="Track Numbers" sub="Prefix filename with track number" settingKey="use_track_numbers" />
          <ToggleRow label="Album Track Numbers" sub="Use album track number" settingKey="use_album_track_numbers" />
          <ToggleRow label="Artist Subfolders" sub="Organize by artist" settingKey="use_artist_subfolders" />
          <ToggleRow label="Album Subfolders" sub="Organize by album" settingKey="use_album_subfolders" />
        </div>

        {/* Metadata */}
        <div className={`settings-section ${activeTab === "metadata" ? "active" : ""}`}>
          <ToggleRow label="Embed Lyrics" sub="Embed synchronized lyrics into audio files" settingKey="lyrics" defaultVal={true} />
          <ToggleRow label="Enrich Metadata" sub="Fetch extra metadata from multiple sources" settingKey="enrich_metadata" defaultVal={true} />

          <div className="settings-group">
            <div className="settings-label">Lyrics Providers</div>
            <select className="select" multiple size={5} value={settings.lyrics_providers || LYRICS_PROVIDERS}
              onChange={(e) => update("lyrics_providers", [...e.target.selectedOptions].map((o) => o.value))}>
              {LYRICS_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div className="settings-group">
            <div className="settings-label">Enrichment Providers</div>
            <select className="select" multiple size={5} value={settings.enrich_providers || ENRICH_PROVIDERS}
              onChange={(e) => update("enrich_providers", [...e.target.selectedOptions].map((o) => o.value))}>
              {ENRICH_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {/* Status */}
        <div className={`settings-section ${activeTab === "status" ? "active" : ""}`}>
          <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
            <span className="settings-label">Provider Health</span>
            <button className="btn btn-primary" onClick={runHealthCheck} disabled={healthLoading}>
              {healthLoading ? <><div className="spinner" /> Checking…</> : "Check All"}
            </button>
          </div>

          {healthResults.length > 0 ? (
            <div className="health-grid">
              {healthResults.map((r, i) => (
                <div key={i} className="health-card">
                  <div className="health-card-header">
                    <span className="provider-name">{r.provider}</span>
                    <span className={`status-badge ${r.ok ? "ok" : "error"}`}>
                      {r.ok ? "✓ Online" : "✗ Offline"}
                    </span>
                  </div>
                  {r.latency != null && (
                    <span className="health-latency">{r.latency.toFixed(0)} ms</span>
                  )}
                  {r.detail && (
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.detail}</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
              <p>Click "Check All" to test provider availability.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
