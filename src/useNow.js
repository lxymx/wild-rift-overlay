import { useEffect, useState } from "react";

// Re-renders on an interval so clock-driven overlays stay live.
export function useNow(intervalMs = 500) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now + (window.__serverOffset || 0);
}
