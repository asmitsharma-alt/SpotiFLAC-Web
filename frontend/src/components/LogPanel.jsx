import { useRef, useEffect } from "react";
import { useStore } from "../store";

export function LogPanel() {
  const { logs, clearLogs, progressLabel } = useStore();
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  function copyLogs() {
    const text = logs.map((l) => l.message).join("\n");
    navigator.clipboard.writeText(text).catch(() => {});
  }

  return (
    <div className="log-panel">
      <div className="log-header">
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
          ▸ terminal
          {progressLabel && (
            <span style={{ marginLeft: 12, color: "var(--accent)", fontWeight: 400 }}>
              {progressLabel}
            </span>
          )}
        </span>
        <div className="flex gap-2">
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={copyLogs}>Copy</button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={clearLogs}>Clear</button>
        </div>
      </div>
      <div className="log-body">
        {logs.length === 0 && (
          <span className="log-entry">Waiting for events…</span>
        )}
        {logs.map((entry) => (
          <div key={entry.id} className={`log-entry ${entry.type || ""}`}>
            {entry.message}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
