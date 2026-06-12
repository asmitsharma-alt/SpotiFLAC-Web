/**
 * Centralised REST API client for SpotiFLAC Web.
 * All fetch() calls go through here — easy to swap base URL in production.
 */

const BASE = "/api";

async function _request(method, path, body) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || res.statusText);
  }
  return res.json();
}

const get  = (path)        => _request("GET",    path);
const post = (path, body)  => _request("POST",   path, body);
const del  = (path, body)  => _request("DELETE", path, body);

export const api = {
  // Version & status
  getVersion:       ()         => get("/version"),
  getLatestVersion: ()         => get("/version/latest"),
  getFfmpegStatus:  ()         => get("/status/ffmpeg"),
  getNetworkStatus: ()         => get("/status/network"),

  // Fetch metadata for a URL (async — results come via WebSocket)
  fetchMetadata:    (url)      => post("/fetch",   { url }),

  // Download (returns { job_id })
  startDownload:    (url, indices, config) =>
                                  post("/download", { url, indices, config }),
  getJobStatus:     (jobId)    => get(`/download/${jobId}/status`),
  getFileUrl:       (jobId, filename) =>
                                  `${BASE}/download/${jobId}/file/${encodeURIComponent(filename)}`,
  getZipUrl:        (jobId)    => `${BASE}/download/${jobId}/zip`,

  // Search (async — results come via WebSocket)
  search:           (query, limit = 50) => post("/search", { query, limit }),

  // Home feed & extras
  getHomeFeed:      ()         => get("/home-feed"),
  getTrackPreview:  (id)       => get(`/track/${id}/preview`),
  getArtistImages:  (url)      => get(`/artist/images?url=${encodeURIComponent(url)}`),

  // Settings
  loadSettings:     ()         => get("/settings"),
  saveSettings:     (cfg)      => post("/settings", cfg),

  // Profiles
  getProfiles:      ()         => get("/profiles"),
  loadProfile:      (name)     => get(`/profiles/${encodeURIComponent(name)}`),
  saveProfile:      (name, cfg)=> post(`/profiles/${encodeURIComponent(name)}`, cfg),
  deleteProfile:    (name)     => del(`/profiles/${encodeURIComponent(name)}`),

  // History
  getHistory:       ()         => get("/history"),
  removeHistory:    (url)      => del("/history", { url }),

  // Health check (async — results come via WebSocket)
  runHealthCheck:   (services) => post("/health-check", { services }),
  checkQobuzApi:    (url)      => post("/check/qobuz",  { url }),
  checkTidalApi:    (url)      => post("/check/tidal",  { url }),

  // Lyrics & covers
  downloadLyrics:   (track)    => `${BASE}/lyrics`,   // POST with track body
  downloadCover:    (track)    => `${BASE}/cover`,     // POST with track body

  // Bulk (returns ZIP download URLs)
  bulkCoversUrl:    ()         => `${BASE}/covers/bulk`,
  bulkLyricsUrl:    ()         => `${BASE}/lyrics/bulk`,
};

/** Helper: POST a track body and trigger a browser file download. */
export async function downloadBlob(endpoint, body, filename) {
  const res = await fetch(`${BASE}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

/** Trigger a browser download from a plain GET URL. */
export function downloadUrl(url, filename) {
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: filename || "",
  });
  document.body.appendChild(a);
  a.click();
  a.remove();
}
