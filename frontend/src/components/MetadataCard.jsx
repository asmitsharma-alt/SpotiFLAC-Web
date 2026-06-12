import { useStore } from "../store";
import { api, downloadBlob, downloadUrl } from "../api/client";

function QualityBadge({ quality }) {
  return (
    <span className="status-badge ok" style={{ fontSize: "10px" }}>
      🎵 {quality || "FLAC"}
    </span>
  );
}

function SourceBadge({ source }) {
  const icons = {
    spotify: "🎧",
    tidal: "🌊",
    apple: "🍎",
    deezer: "🎶",
  };
  return (
    <span className="metadata-source-badge">
      {icons[source] || "🎵"} {source || "unknown"}
    </span>
  );
}

export function MetadataCard() {
  const { metadata, tracks, currentUrl } = useStore();

  if (!metadata) return null;

  const {
    title, artist, cover, quality, source,
    description, followers, owner, release_date, track_count,
    artist_biography, artist_listeners, artist_rank,
  } = metadata;

  const trackCount = track_count ?? tracks.length;

  return (
    <div className="metadata-card">
      {cover
        ? <img className="metadata-cover" src={cover} alt={title} loading="lazy" />
        : (
          <div className="metadata-cover-placeholder">
            <svg viewBox="0 0 24 24" fill="currentColor" width={48} height={48}>
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.93 7.27a.75.75 0 0 1-.22 1 12.68 12.68 0 0 0-7.35 2.73.75.75 0 0 1-.78-1.27 14.18 14.18 0 0 1 8-2.95.75.75 0 0 1 .35.49z"/>
            </svg>
          </div>
        )
      }

      <div className="metadata-info">
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <SourceBadge source={source} />
          <QualityBadge quality={quality} />
        </div>

        <div className="metadata-title">{title || "Unknown"}</div>
        <div className="metadata-artist">{artist || "Unknown Artist"}</div>

        <div className="metadata-meta">
          {trackCount > 0 && (
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} width={13} height={13}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              {trackCount} tracks
            </span>
          )}
          {release_date && (
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} width={13} height={13}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              {release_date?.slice(0, 4)}
            </span>
          )}
          {followers != null && (
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} width={13} height={13}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              {Number(followers).toLocaleString()}
            </span>
          )}
          {owner && <span>by {owner}</span>}
          {artist_listeners != null && (
            <span>{Number(artist_listeners).toLocaleString()} listeners</span>
          )}
        </div>

        {description && (
          <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginTop: 4, maxWidth: 500 }}>
            {description.slice(0, 200)}{description.length > 200 ? "…" : ""}
          </p>
        )}

        {artist_biography && (
          <p style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginTop: 4, maxWidth: 500 }}>
            {artist_biography.slice(0, 200)}{artist_biography.length > 200 ? "…" : ""}
          </p>
        )}

        <div className="metadata-actions">
          <DownloadAllBtn tracks={tracks} url={currentUrl} />
          <CoverBtn cover={cover} title={title} artist={artist} />
        </div>
      </div>
    </div>
  );
}

function DownloadAllBtn({ tracks, url }) {
  const { addToast, setActiveJobId } = useStore();
  const indices = tracks.map((_, i) => i);

  async function handleDownloadAll() {
    if (!url || !indices.length) return;
    try {
      const config = { services: ["deezer"], quality: "LOSSLESS", allow_fallback: true };
      const { job_id } = await api.startDownload(url, indices, config);
      setActiveJobId(job_id);
      addToast(`Download started! (${indices.length} tracks)`, "success");
    } catch (err) {
      addToast(`Failed to start: ${err.message}`, "error");
    }
  }

  if (!tracks.length) return null;

  return (
    <button className="btn btn-primary" onClick={handleDownloadAll}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      Download All ({tracks.length})
    </button>
  );
}

function CoverBtn({ cover, title, artist }) {
  const { addToast } = useStore();
  if (!cover) return null;

  async function handleSaveCover() {
    try {
      await downloadBlob("/cover", { cover, title, artist }, `${artist} - ${title}.jpg`);
    } catch {
      addToast("Failed to download cover", "error");
    }
  }

  return (
    <button className="btn" onClick={handleSaveCover}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
      Save Cover
    </button>
  );
}
