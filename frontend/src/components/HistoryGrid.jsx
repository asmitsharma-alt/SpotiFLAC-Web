import { useStore } from "../store";
import { api } from "../api/client";

export function HistoryGrid() {
  const { history, setHistory, setCurrentUrl, addToast } = useStore();

  if (!history.length) return null;

  async function refetch(item) {
    setCurrentUrl(item.url);
    try {
      await api.fetchMetadata(item.url);
    } catch (err) {
      addToast(err.message, "error");
    }
  }

  async function removeItem(url) {
    try {
      await api.removeHistory(url);
      setHistory(history.filter((h) => h.url !== url));
    } catch {}
  }

  return (
    <div>
      <div className="section-heading" style={{ marginBottom: 12 }}>
        Recent
      </div>
      <div className="history-grid">
        {history.map((item) => (
          <div key={item.url} className="history-card" onClick={() => refetch(item)}>
            {item.cover
              ? <img className="history-cover" src={item.cover} alt={item.label} loading="lazy" />
              : <div className="history-cover" style={{ background: "var(--bg-elevated)", display: "flex", alignItems: "center", justifyContent: "center", aspectRatio: 1 }}>
                  <span style={{ fontSize: 32 }}>🎵</span>
                </div>
            }
            <div className="history-info">
              <div className="history-name">{item.label || "Unknown"}</div>
              <div className="history-meta">
                {item.url_type && <span>{item.url_type} · </span>}
                {item.track_count != null && <span>{item.track_count} tracks</span>}
              </div>
            </div>
            <button
              className="history-remove"
              title="Remove"
              onClick={(e) => { e.stopPropagation(); removeItem(item.url); }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
