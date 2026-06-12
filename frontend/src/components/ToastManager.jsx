import { useEffect } from "react";
import { useStore } from "../store";

const ICONS = { success: "✓", error: "✗", warning: "⚠", info: "ℹ" };
const AUTO_DISMISS = 4500;

export function ToastManager() {
  const { toasts, removeToast } = useStore();

  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} onClose={() => removeToast(t.id)} />
      ))}
    </div>
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, AUTO_DISMISS);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`toast ${toast.type}`}>
      <span className="toast-icon">{ICONS[toast.type] || "ℹ"}</span>
      <span className="toast-msg">{toast.message}</span>
      <button className="toast-close" onClick={onClose}>×</button>
    </div>
  );
}
