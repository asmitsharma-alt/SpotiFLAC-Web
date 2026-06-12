import { useState, useRef } from "react";
import { useStore } from "../store";
import { api } from "../api/client";

export function SearchBar() {
  const [mode, setMode] = useState("link");   // "link" | "search"
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const { setCurrentUrl, setSearchLoading, addToast } = useStore();
  const inputRef = useRef(null);

  async function handleSubmit(e) {
    e?.preventDefault();
    const q = value.trim();
    if (!q) return;
    setLoading(true);
    try {
      if (mode === "link") {
        setCurrentUrl(q);
        await api.fetchMetadata(q);
        // Results arrive via WebSocket (metadata + tracklist events)
      } else {
        setSearchLoading(true);
        await api.search(q, 50);
        // Results arrive via WebSocket (search_results event)
      }
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") handleSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className="search-bar-wrap">
      {/* Mode toggle */}
      <div className="mode-toggle">
        <button
          type="button"
          className={`mode-btn ${mode === "link" ? "active" : ""}`}
          onClick={() => setMode("link")}
        >
          🔗 Link
        </button>
        <button
          type="button"
          className={`mode-btn ${mode === "search" ? "active" : ""}`}
          onClick={() => setMode("search")}
        >
          🔍 Search
        </button>
      </div>

      {/* Input */}
      <div className="search-input-group">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          {mode === "link"
            ? <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>
            : <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>
          }
        </svg>
        <input
          ref={inputRef}
          className="search-input"
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            mode === "link"
              ? "Paste Spotify, Tidal, or Apple Music URL…"
              : "Search tracks, albums, artists, playlists…"
          }
          spellCheck={false}
          autoComplete="off"
        />
        {loading && <div className="spinner" />}
      </div>

      {/* Submit */}
      <button className="fetch-btn" type="submit" disabled={loading || !value.trim()}>
        {mode === "link" ? "Fetch" : "Search"}
      </button>
    </form>
  );
}
