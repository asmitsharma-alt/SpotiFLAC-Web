import { useEffect } from "react";
import { useWebSocket } from "../hooks/useWebSocket";
import { useStore } from "../store";
import { api } from "../api/client";
import { SearchBar } from "./SearchBar";
import { MetadataCard } from "./MetadataCard";
import { TrackTable } from "./TrackTable";
import { HistoryGrid } from "./HistoryGrid";
import { SettingsPanel } from "./SettingsPanel";
import { LogPanel } from "./LogPanel";
import { DownloadQueue } from "./DownloadQueue";
import { ToastManager } from "./ToastManager";

// Nav icons (inline SVG)
const HomeIcon   = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>;
const ExploreIcon= () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;
const LogsIcon   = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/></svg>;
const SettingsIcon=() => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93A10 10 0 0 0 4.93 19.07M4.93 4.93A10 10 0 0 0 19.07 19.07"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>;

const VIEWS = [
  { id: "home",     label: "Home",     Icon: HomeIcon },
  { id: "logs",     label: "Logs",     Icon: LogsIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

export function Layout() {
  const { activeView, setActiveView, setHistory, setProfiles, setSettings } = useStore();
  useWebSocket();

  // Boot: load history, profiles, settings
  useEffect(() => {
    api.getHistory().then(setHistory).catch(() => {});
    api.getProfiles().then(setProfiles).catch(() => {});
    api.loadSettings().then(setSettings).catch(() => {});
  }, []);

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.93 7.27a.75.75 0 0 1-.22 1A12.68 12.68 0 0 0 9.36 13a.75.75 0 0 1-.78-1.27 14.18 14.18 0 0 1 8-2.95.75.75 0 0 1 .35.49zm.73 2.69a.94.94 0 0 1-.28 1.27 10.6 10.6 0 0 0-6.49 2.21.94.94 0 1 1-.94-1.62A12.47 12.47 0 0 1 17.39 11a.94.94 0 0 1 .27.96zM8.25 17.12a1.12 1.12 0 0 1 .32-1.56 8.59 8.59 0 0 1 4.9-1.49 1.12 1.12 0 0 1 0 2.24 6.38 6.38 0 0 0-3.66 1.13 1.12 1.12 0 0 1-1.56-.32z"/></svg>
        </div>

        {VIEWS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`nav-btn ${activeView === id ? "active" : ""}`}
            data-tooltip={label}
            onClick={() => setActiveView(id)}
          >
            <Icon />
          </button>
        ))}
      </aside>

      {/* Main content */}
      <main className="main-content">
        <div className={`view ${activeView === "home" ? "active" : ""}`}>
          <SearchBar />
          <MetadataCard />
          <TrackTable />
          <HistoryGrid />
        </div>

        <div className={`view ${activeView === "logs" ? "active" : ""}`}>
          <LogPanel />
        </div>

        <div className={`view ${activeView === "settings" ? "active" : ""}`}>
          <SettingsPanel />
        </div>
      </main>

      <DownloadQueue />
      <ToastManager />
    </div>
  );
}
