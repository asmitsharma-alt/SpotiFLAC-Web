/**
 * Global Zustand store — single source of truth for all app state.
 */
import { create } from "zustand";

export const useStore = create((set, get) => ({
  // ── Navigation ────────────────────────────────────────────────────────────
  activeView: "home",  // home | explore | logs | settings
  setActiveView: (v) => set({ activeView: v }),

  // ── Metadata card ─────────────────────────────────────────────────────────
  metadata: null,
  setMetadata: (data) => set({ metadata: data }),

  // ── Track list ────────────────────────────────────────────────────────────
  tracks: [],
  setTracks: (tracks) => set({ tracks }),
  currentUrl: "",
  setCurrentUrl: (url) => set({ currentUrl: url }),

  // ── Download ──────────────────────────────────────────────────────────────
  downloadQueue: [],      // TrackStatus[]
  downloadStats: null,    // { total_downloaded, current_speed }
  downloadFinished: null, // boolean | null
  activeJobId: null,
  setActiveJobId: (id) => set({ activeJobId: id }),
  clearDownload: () => set({ downloadQueue: [], downloadFinished: null, activeJobId: null }),

  // ── Search results ────────────────────────────────────────────────────────
  searchResults: null,    // { tracks, albums, artists, playlists }
  searchLoading: false,
  searchError: null,
  setSearchLoading: (v) => set({ searchLoading: v, searchError: null }),
  clearSearch: () => set({ searchResults: null, searchLoading: false, searchError: null }),

  // ── Console logs ──────────────────────────────────────────────────────────
  logs: [],
  addLog: (message, type) =>
    set((s) => ({ logs: [...s.logs.slice(-499), { message, type, id: Date.now() + Math.random() }] })),
  clearLogs: () => set({ logs: [] }),

  // ── Progress label ────────────────────────────────────────────────────────
  progressLabel: "",
  setProgressLabel: (label) => set({ progressLabel: label }),

  // ── History ───────────────────────────────────────────────────────────────
  history: [],
  setHistory: (h) => set({ history: h }),

  // ── Profiles ──────────────────────────────────────────────────────────────
  profiles: [],
  setProfiles: (p) => set({ profiles: p }),

  // ── Health check ─────────────────────────────────────────────────────────
  healthResults: [],
  healthLoading: false,
  setHealthLoading: (v) => set({ healthLoading: v }),

  // ── Toasts ───────────────────────────────────────────────────────────────
  toasts: [],
  addToast: (message, type = "info") =>
    set((s) => ({
      toasts: [...s.toasts, { id: Date.now() + Math.random(), message, type }],
    })),
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  // ── Misc ──────────────────────────────────────────────────────────────────
  ffmpegWarning: false,
  settings: {},
  setSettings: (s) => set({ settings: s }),

  // ── WebSocket event router ────────────────────────────────────────────────
  handleWsEvent: (event, data) => {
    const s = get();
    switch (event) {
      case "log":
        s.addLog(data.message, data.type);
        break;
      case "progress":
        set({ progressLabel: data.label });
        break;
      case "metadata":
        set({ metadata: data });
        break;
      case "tracklist":
        set({ tracks: data });
        break;
      case "download_stats":
        set({ downloadQueue: data.queue || [], downloadStats: data });
        break;
      case "download_finished":
        set({ downloadFinished: data.success });
        s.addToast(
          data.success ? "Download complete!" : "Download finished with errors.",
          data.success ? "success" : "error"
        );
        break;
      case "search_results":
        set({ searchResults: data, searchLoading: false });
        break;
      case "search_error":
        set({ searchError: data.message, searchLoading: false });
        s.addToast(`Search error: ${data.message}`, "error");
        break;
      case "health_results":
        set({ healthResults: data, healthLoading: false });
        break;
      case "ffmpeg_warning":
        set({ ffmpegWarning: true });
        s.addToast("⚠ ffmpeg not found — some providers may fail.", "warning");
        break;
      default:
        break;
    }
  },
}));
