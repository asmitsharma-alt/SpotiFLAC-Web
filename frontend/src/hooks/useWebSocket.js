/**
 * Auto-reconnecting WebSocket hook.
 * Dispatches events from the backend to the Zustand store.
 */
import { useEffect, useRef } from "react";
import { useStore } from "../store";

// Use wss:// on HTTPS (Render/production), ws:// on HTTP (local dev)
const WS_PROTO = window.location.protocol === "https:" ? "wss" : "ws";
const WS_URL = `${WS_PROTO}://${window.location.host}/api/ws`;
const RECONNECT_DELAY_MS = 3000;

export function useWebSocket() {
  const wsRef = useRef(null);
  const { handleWsEvent } = useStore();

  useEffect(() => {
    let destroyed = false;

    function connect() {
      if (destroyed) return;
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("[WS] Connected");
        // Send a keepalive ping every 25s
        ws._pingInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send("ping");
        }, 25000);
      };

      ws.onmessage = (e) => {
        if (e.data === "pong") return;
        try {
          const { event, data } = JSON.parse(e.data);
          handleWsEvent(event, data);
        } catch (err) {
          console.warn("[WS] Bad message:", e.data, err);
        }
      };

      ws.onclose = () => {
        clearInterval(ws._pingInterval);
        if (!destroyed) {
          console.log(`[WS] Disconnected — reconnecting in ${RECONNECT_DELAY_MS}ms…`);
          setTimeout(connect, RECONNECT_DELAY_MS);
        }
      };

      ws.onerror = () => ws.close();
    }

    connect();
    return () => {
      destroyed = true;
      wsRef.current?.close();
    };
  }, [handleWsEvent]);

  return wsRef;
}
