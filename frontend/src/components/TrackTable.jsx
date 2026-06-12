import { useState, useMemo } from "react";
import { useStore } from "../store";
import { api, downloadBlob, downloadUrl } from "../api/client";

function msToTime(ms) {
  if (!ms) return "—";
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export function TrackTable() {
  const { tracks, currentUrl, addToast, setActiveJobId } = useStore();
  const [filter, setFilter] = useState("");
  const [sortKey, setSortKey] = useState("_index");
  const [sortDir, setSortDir] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 50;

  const filtered = useMemo(() => {
    const q = filter.toLowerCase();
    return tracks.filter(
      (t) =>
        !q ||
        (t.title || "").toLowerCase().includes(q) ||
        (t.artists || t.artist || "").toLowerCase().includes(q) ||
        (t.album || "").toLowerCase().includes(q)
    );
  }, [tracks, filter]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const va = a[sortKey] ?? "";
      const vb = b[sortKey] ?? "";
      if (va < vb) return -sortDir;
      if (va > vb) return sortDir;
      return 0;
    });
  }, [filtered, sortKey, sortDir]);

  const paged = useMemo(
    () => sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [sorted, page]
  );

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);

  if (!tracks.length) return null;

  function toggleSort(key) {
    if (sortKey === key) setSortDir((d) => -d);
    else { setSortKey(key); setSortDir(1); }
  }

  function toggleSelectAll(e) {
    if (e.target.checked) setSelected(new Set(paged.map((t) => t._index)));
    else setSelected(new Set());
  }

  function toggleSelect(idx) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  }

  async function downloadTrack(track) {
    if (!currentUrl) return;
    try {
      const config = { services: ["deezer"], quality: "LOSSLESS", allow_fallback: true };
      const { job_id } = await api.startDownload(currentUrl, [track._index], config);
      setActiveJobId(job_id);
      addToast(`Downloading: ${track.title}`, "info");
    } catch (err) {
      addToast(`Error: ${err.message}`, "error");
    }
  }

  async function downloadSelected() {
    if (!currentUrl || !selected.size) return;
    try {
      const config = { services: ["deezer"], quality: "LOSSLESS", allow_fallback: true };
      const { job_id } = await api.startDownload(currentUrl, [...selected], config);
      setActiveJobId(job_id);
      addToast(`Downloading ${selected.size} tracks…`, "success");
    } catch (err) {
      addToast(`Error: ${err.message}`, "error");
    }
  }

  async function downloadLyricsForTrack(track) {
    try {
      await downloadBlob(
        "/lyrics",
        { title: track.title, artist: track.artists || track.artist, isrc: track.isrc, duration_ms: track.duration_ms, id: track.id },
        `${track.artists || track.artist} - ${track.title}.lrc`
      );
    } catch {
      addToast("Lyrics not found", "error");
    }
  }

  function SortIcon({ col }) {
    if (sortKey !== col) return null;
    return <span style={{ marginLeft: 4 }}>{sortDir === 1 ? "↑" : "↓"}</span>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Table controls */}
      <div className="flex items-center justify-between">
        <div className="section-heading">
          {tracks.length} Tracks
          {selected.size > 0 && (
            <button
              className="btn btn-primary"
              style={{ marginLeft: 12, padding: "5px 14px", fontSize: 12 }}
              onClick={downloadSelected}
            >
              ↓ Download Selected ({selected.size})
            </button>
          )}
        </div>
        <div className="track-controls">
          <input
            className="track-search"
            type="text"
            placeholder="Filter tracks…"
            value={filter}
            onChange={(e) => { setFilter(e.target.value); setPage(0); }}
          />
        </div>
      </div>

      <div className="track-table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }}>
                <input
                  type="checkbox"
                  onChange={toggleSelectAll}
                  checked={paged.length > 0 && paged.every((t) => selected.has(t._index))}
                />
              </th>
              <th style={{ width: 44 }} onClick={() => toggleSort("_index")}>#<SortIcon col="_index" /></th>
              <th style={{ width: 44 }}></th>
              <th onClick={() => toggleSort("title")}>Title <SortIcon col="title" /></th>
              <th onClick={() => toggleSort("artists")}>Artist <SortIcon col="artists" /></th>
              <th onClick={() => toggleSort("duration_ms")}>Duration <SortIcon col="duration_ms" /></th>
              <th>ISRC</th>
              <th style={{ width: 100 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paged.map((track) => (
              <tr key={track.id || track._index} className="track-row">
                <td>
                  <input
                    type="checkbox"
                    checked={selected.has(track._index)}
                    onChange={() => toggleSelect(track._index)}
                  />
                </td>
                <td className="track-num">{(track._index ?? 0) + 1}</td>
                <td>
                  {track.cover_url || track.cover
                    ? <img className="track-cover-thumb" src={track.cover_url || track.cover} alt="" />
                    : <div className="track-cover-thumb" style={{ background: "var(--bg-elevated)", borderRadius: 6 }} />
                  }
                </td>
                <td className="track-title-col">
                  <div className="track-name">
                    {track.title}
                    {track.is_explicit && <span className="explicit-badge">E</span>}
                  </div>
                  <div className="track-album">{track.album}</div>
                </td>
                <td style={{ color: "var(--text-secondary)" }}>
                  {track.artists || track.artist || "—"}
                </td>
                <td className="duration">{msToTime(track.duration_ms)}</td>
                <td className="isrc-tag">{track.isrc || "—"}</td>
                <td>
                  <div className="row-actions">
                    <button
                      className="download-icon-btn"
                      title="Download"
                      onClick={() => downloadTrack(track)}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    </button>
                    <button
                      className="icon-btn"
                      title="Download Lyrics"
                      onClick={() => downloadLyricsForTrack(track)}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                    </button>
                    {(track.external_url || track.external_urls) && (
                      <a
                        className="icon-btn"
                        href={track.external_url || track.external_urls}
                        target="_blank"
                        rel="noreferrer"
                        title="Open in Spotify"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between" style={{ padding: "12px 16px", borderTop: "1px solid var(--border)" }}>
            <span className="text-sm text-muted">
              Page {page + 1} of {totalPages} · {sorted.length} tracks
            </span>
            <div className="flex gap-2">
              <button className="btn" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>← Prev</button>
              <button className="btn" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next →</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
