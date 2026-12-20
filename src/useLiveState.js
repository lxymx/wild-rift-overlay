import { useCallback, useEffect, useRef, useState } from "react";

// Reads the shared state from the Node server, keeps it live over SSE,
// and posts changes back (debounced).
export function useLiveState() {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const stateRef = useRef(null);
  const revRef = useRef(-1);
  const savingRef = useRef(false);
  const timerRef = useRef(null);

  const mode = new URLSearchParams(window.location.search).get("mode") === "test" ? "test" : "live";
  const qs = mode === "test" ? "?mode=test" : "";

  useEffect(() => {
    let alive = true;

    fetch("/api/state" + qs)
      .then((r) => r.json())
      .then((s) => {
        if (!alive || !s) return;
        revRef.current = s.rev;
        stateRef.current = s;
        setState(s);
      })
      .catch(() => {});

    const es = new EventSource("/api/events" + qs);
    es.onopen = () => alive && setConnected(true);
    es.onerror = () => alive && setConnected(false);
    es.onmessage = (event) => {
      if (savingRef.current) return;
      try {
        const data = JSON.parse(event.data);
        if (!data.state) return;
        if (data.serverNow) window.__serverOffset = data.serverNow - Date.now();
        if (data.state.rev >= revRef.current) {
          revRef.current = data.state.rev;
          stateRef.current = data.state;
          setState(data.state);
        }
      } catch {
        /* ignore bad frame */
      }
    };

    return () => {
      alive = false;
      es.close();
      clearTimeout(timerRef.current);
    };
  }, []);

  const update = useCallback((fn) => {
    const current = stateRef.current;
    if (!current) return;
    const next = fn(structuredClone(current));
    if (!next) return;
    stateRef.current = next;
    setState(next);
    savingRef.current = true;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/state" + qs, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        const json = await res.json();
        if (typeof json.rev === "number") revRef.current = json.rev;
      } catch {
        /* keep local state; next edit retries */
      } finally {
        savingRef.current = false;
      }
    }, 150);
  }, []);

  return { state, update, connected };
}
