import { useState } from "react";
import { useStore } from "../store";
import { api, downloadUrl } from "../api/client";

export function DownloadQueue() {
  const { downloadQueue, downloadStats, downloadFinished, activeJobId, clearDownload, addToast } = useStore();
  const [open, setOpen] = useState(false);

  if (!activeJobId && !downloadQueue.length) return null;

  const total     = downloadQueue.length;
  const done      = downloadQueue.filter((t) => t.status === "done" || t.status === "skipped").length;
  const failed    = downloadQueue.filter((t) => t.status === "failed").length;
  const running   = downloadQueue.filter((t) => t.status === "downloading").length;
  const mb        = downloadStats ? (downloadStats.total_downloaded / 1_048_576).toFixed(1) : "0.0";

  function handleDownloadZip() {
    if (activeJobId) {
      downloadUrl(api.getZipUrl(activeJobId), `SpotiFLAC-${activeJobId.slice(0, 8)}.zip`);
    }
  }

  function handleDownloadFile(track) {
    if (!activeJobId || !track.file_path) return;
    const filename = track.file_path.split(/[\\/]/).pop();
    downloadUrl(api.getFileUrl(activeJobId, filename), filename);
  }

  function statusIcon(s) {
    if (s === "done")        return <span style={{ color: "var(--ok)" }}>✓</span>;
    if (s === "failed")      return <span style={{ color: "var(--error)" }}>✗</span>;
    if (s === "skipped")     return <span style={{ color: "var(--warn)" }}>⊘</span>;
    if (s === "downloading") return <div className="spinner" />;
    return <span style={{ color: "var(--text-muted)" }}>·</span>;
  }

  return (
    <>
      {/* Dock bar */}
      {!open && (
        <div className="queue-dock" onClick={() => setOpen(true)} style={{ cursor: "pointer" }}>
          <div className="queue-dock-stats">
            {running > 0 && <div className="spinner" />}
            <span><strong>{done}</strong>/{total} tracks</span>
            {failed > 0 && <span style={{ color: "var(--error)" }}>{failed} failed</span>}
            <span>{mb} MB</span>
            {downloadFinished && <span className="status-badge ok">✓ Complete</span>}
          </div>
          <div className="flex gap-2">
            {downloadFinished && (
              <button className="btn btn-primary" onClick={(e) => { e.stopPropagation(); handleDownloadZip(); }}>
                ↓ Download ZIP
              </button>
            )}
            <button className="btn" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
              Details ↑
            </button>
            <button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); clearDownload(); }}>
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Slide-out drawer */}
      {open && (
        <div className="queue-drawer">
          <div className="drawer-handle" onClick={() => setOpen(false)} />
          <div className="drawer-header">
            <span className="drawer-title">Download Queue</span>
            <div className="flex gap-2 items-center">
              <div className="drawer-counts">
                <span><strong style={{ color: "var(--ok)" }}>{done}</strong> done</span>
                {failed > 0 && <span><strong style={{ color: "var(--error)" }}>{failed}</strong> failed</span>}
                <span>{total} total · {mb} MB</span>
              </div>
              {downloadFinished && (
                <button className="btn btn-primary" style={{ padding: "5px 12px", fontSize: 12 }} onClick={handleDownloadZip}>
                  ↓ ZIP All
                </button>
              )}
              <button className="btn btn-ghost" onClick={() => { clearDownload(); setOpen(false); }}>Clear</button>
              <button className="btn btn-ghost" onClick={() => setOpen(false)}>✕</button>
            </div>
          </div>

          <div className="drawer-body">
            {downloadQueue.map((track, i) => (
              <div key={i} className="queue-item">
                <div style={{ width: 20, flexShrink: 0 }}>{statusIcon(track.status)}</div>
                <div className="queue-item-info">
                  <div className="queue-item-name">{track.track_name || `Track ${i + 1}`}</div>
                  <div className="queue-item-artist">{track.artist_name}</div>
                </div>
                <div className="queue-item-progress">
                  <div className="progress-bar-wrap">
                    <div className="progress-bar-fill" style={{ width: `${track.progress || 0}%` }} />
                  </div>
                </div>
                <span className={`status-badge ${track.status === "done" ? "ok" : track.status === "failed" ? "error" : "queue"}`} style={{ fontSize: 11 }}>
                  {track.status}
                </span>
                {track.status === "done" && track.file_path && (
                  <button className="icon-btn" title="Download file" onClick={() => handleDownloadFile(track)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  </button>
                )}
              </div>
            ))}
            {!downloadQueue.length && (
              <div className="empty-state">
                <p>No downloads yet</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
