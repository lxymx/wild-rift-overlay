import { useEffect, useState } from "react";
import { useLiveState } from "./useLiveState.js";
import { casterList, casterSocialText } from "../shared/overlays.js";
import { SlotIcon } from "./SlotIcon.jsx";

const CASTERS_PATH = "/overlay/casters";
const AUTO_HIDE_OPTIONS = [
  [0, "Off"],
  [8, "8s"],
  [10, "10s"],
  [15, "15s"],
];

function Crest({ src, accent, size = 112 }) {
  if (src) {
    return <img className="casters-crest-img" src={src} alt="" style={{ width: size, height: size, objectFit: "contain" }} />;
  }
  return (
    <svg className="casters-crest-svg" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="crest-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#c7cedd" />
          <stop offset="100%" stopColor="#7b8499" />
        </linearGradient>
      </defs>
      <path d="M60 6 L104 24 V58 C104 86 84 104 60 114 C36 104 16 86 16 58 V24 Z" fill="#0B0D17" stroke="url(#crest-metal)" strokeWidth="4" />
      <path d="M60 16 L94 30 V57 C94 79 79 95 60 103 C41 95 26 79 26 57 V30 Z" fill="rgba(37, 99, 235, 0.18)" stroke={accent} strokeWidth="2" />
      <path d="M38 54 L60 36 L82 54 L74 54 L74 76 L46 76 L46 54 Z" fill="url(#crest-metal)" />
      <circle cx="60" cy="64" r="7" fill={accent} />
    </svg>
  );
}

export default function CastersOverlay() {
  const { state } = useLiveState();
  const [expired, setExpired] = useState(false);

  const c = state?.casters || {};
  const on = Boolean(c.on);
  const autoHide = Number(c.autoHide) || 0;
  const shownAt = Number(c.shownAt) || 0;

  // Auto-hide timer: counts from the moment the lower third was switched on.
  useEffect(() => {
    setExpired(false);
    if (!on || !autoHide) return undefined;
    const started = shownAt || Date.now();
    const left = Math.max(0, autoHide * 1000 - (Date.now() - started));
    if (left === 0) {
      setExpired(true);
      return undefined;
    }
    const timer = setTimeout(() => setExpired(true), left);
    return () => clearTimeout(timer);
  }, [on, autoHide, shownAt]);

  if (!state) return null;

  const active = on && !expired;
  const idleMode = c.idleMode === "hidden" ? "hidden" : "bar";
  const accent = /^#[0-9a-f]{6}$/i.test(c.accent || "") ? c.accent : "#2563EB";
  const logo = c.logo || state.tournament?.logo || "";
  const casters = casterList(c);

  return (
    <div className={`casters-overlay ${active ? "is-on" : "is-off"} idle-${idleMode} count-${casters.length}`}>
      <style>{`html, body, #root { background: transparent !important; overflow: hidden; }`}</style>
      <div className="casters-canvas">
        {/* Idle crest: bright tournament crest when the lower third is OFF. */}
        <div className="casters-idle" style={{ "--caster-accent": accent }}>
          <div className="casters-idle-glow" style={{ background: accent }} />
          <Crest src={logo} accent={accent} size={104} />
        </div>

        {/* Active lower third bar */}
        <div className="casters-bar" style={{ "--caster-accent": accent }}>
          <div className="casters-bar-inner">
            <span className="casters-watermark" aria-hidden="true">
              <Crest src={logo} accent={accent} size={300} />
            </span>
            <span className="casters-wing left" style={{ background: accent }}>
              {logo ? <img src={logo} alt="" /> : <Crest src="" accent="#ffffff" size={34} />}
            </span>
            <div className="casters-list">
              {casters.map((p, i) => (
                <div className="caster-block" key={i} style={{ "--i": i }}>
                  <span className="caster-role" style={{ color: accent }}>{p.role || "CASTER"}</span>
                  <span className="caster-name">{p.name || `CASTER ${i + 1}`}</span>
                  <span className="caster-line" style={{ background: accent }} />
                  <span className="caster-social">{casterSocialText(p.social)}</span>
                </div>
              ))}
            </div>
            <span className="casters-wing right" style={{ background: accent }} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Control Room: Casters panel ----------

export function CastersPanel({ state, update }) {
  const [copied, setCopied] = useState("");
  const c = state.casters || {};
  const on = Boolean(c.on);
  const casters = Array.isArray(c.casters) && c.casters.length === 3
    ? c.casters
    : Array.from({ length: 3 }, (_, i) => ({ role: "", name: "", social: "", ...(c.casters?.[i] || {}) }));
  const testMode = new URLSearchParams(window.location.search).get("mode") === "test";
  const path = testMode ? `${CASTERS_PATH}?mode=test` : CASTERS_PATH;
  const accent = /^#[0-9a-f]{6}$/i.test(c.accent || "") ? c.accent : "#2563EB";
  const filledCount = Math.min(3, Math.max(1, casters.filter((p) => p.name || p.social || p.role).length));
  const layout = [1, 2, 3].includes(Number(c.layout)) ? Number(c.layout) : filledCount;
  const idleMode = c.idleMode === "hidden" ? "hidden" : "bar";

  function setCasters(patch) {
    update((s) => {
      if (!s.casters || typeof s.casters !== "object") s.casters = {};
      Object.assign(s.casters, patch);
      return s;
    });
  }

  function toggleOn() {
    update((s) => {
      if (!s.casters || typeof s.casters !== "object") s.casters = {};
      const next = !s.casters.on;
      s.casters.on = next;
      if (next) s.casters.shownAt = Date.now();
      return s;
    });
  }

  function setCaster(index, field, value) {
    update((s) => {
      if (!s.casters || typeof s.casters !== "object") s.casters = {};
      if (!Array.isArray(s.casters.casters)) s.casters.casters = Array.from({ length: 3 }, () => ({ role: "", name: "", social: "" }));
      while (s.casters.casters.length < 3) s.casters.casters.push({ role: "", name: "", social: "" });
      if (!s.casters.casters[index]) s.casters.casters[index] = { role: "", name: "", social: "" };
      s.casters.casters[index][field] = value;
      return s;
    });
  }

  function openWindow() {
    window.open(path, "overlay-casters", "width=1600,height=900");
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setCopied("casters");
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  }

  return (
    <section className="card span-2 casters-panel other-card">
      <div className="card-head" style={{ marginBottom: 10 }}>
        <div>
          <h2 className="other-section-title">Caster Lower Thirds Control</h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
            Animated caster bar for the bottom of the screen. Works for 1, 2 or 3 casters.
          </p>
        </div>
        <div className="card-head-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn small ${on ? "primary" : "ghost"}`}
            onClick={toggleOn}
          >
            SHOW LOWER THIRD ({on ? "ON" : "OFF"})
          </button>
          <button type="button" className="btn small" onClick={openWindow}>Open window</button>
          <button type="button" className="btn small ghost" onClick={copyUrl}>Copy OBS URL</button>
        </div>
      </div>
      {copied && <p className="copied">Copied the casters overlay link.</p>}

      <div className="casters-controls">
        <label style={{ fontSize: 12 }}>Auto-Hide Timer
          <select
            className="input"
            value={Number(c.autoHide) || 0}
            onChange={(e) => setCasters({ autoHide: Number(e.target.value) })}
          >
            {AUTO_HIDE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label style={{ fontSize: 12 }}>Layout
          <select
            className="input"
            value={layout}
            onChange={(e) => setCasters({ layout: Number(e.target.value) })}
          >
            <option value={1}>1 Caster (Solo)</option>
            <option value={2}>2 Casters (Duo)</option>
            <option value={3}>3 Casters (Trio / Desk)</option>
          </select>
        </label>
        <div style={{ fontSize: 12 }}>Idle Mode (when OFF)
          <div className="casters-mode-toggle" role="group" aria-label="Idle mode">
            <button
              type="button"
              className={idleMode === "bar" ? "active" : ""}
              aria-pressed={idleMode === "bar"}
              onClick={() => setCasters({ idleMode: "bar" })}
            >
              Keep Idle Bar Visible
            </button>
            <button
              type="button"
              className={idleMode === "hidden" ? "active" : ""}
              aria-pressed={idleMode === "hidden"}
              onClick={() => setCasters({ idleMode: "hidden" })}
            >
              Full Hide (Transparent)
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12 }}>Tournament Logo
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <SlotIcon icon={c.logo || ""} onChange={(url) => setCasters({ logo: url })} />
              <input
                className="input caster-logo-url"
                placeholder="/icons/logo.png or https://…"
                aria-label="Tournament Logo URL"
                value={c.logo || ""}
                onChange={(e) => setCasters({ logo: e.target.value })}
                maxLength={300}
              />
            </div>
            <span className="muted" style={{ fontSize: 11 }}>Empty uses the tournament logo.</span>
          </div>
        </div>
        <label style={{ fontSize: 12 }}>Accent Color
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            <input
              type="color"
              value={accent}
              onChange={(e) => setCasters({ accent: e.target.value })}
              style={{ width: 44, height: 34, padding: 0, border: "1px solid var(--line)", borderRadius: 8, background: "transparent", cursor: "pointer" }}
            />
            <span className="muted" style={{ fontFamily: "monospace" }}>{accent.toUpperCase()}</span>
          </div>
        </label>
      </div>

      <div className="casters-inputs">
        {casters.slice(0, 3).map((p, i) => (
          <div className="caster-input-card" key={i}>
            <strong>Caster {i + 1}</strong>
            <label style={{ fontSize: 11 }}>Role
              <input className="input" placeholder="Play-by-Play" value={p.role || ""} onChange={(e) => setCaster(i, "role", e.target.value)} maxLength={20} />
            </label>
            <label style={{ fontSize: 11 }}>Name / IGN
              <input className="input" placeholder="Caster Name" value={p.name || ""} onChange={(e) => setCaster(i, "name", e.target.value)} maxLength={28} />
            </label>
            <label style={{ fontSize: 11 }}>Social Handle
              <input className="input" placeholder="@handle" value={p.social || ""} onChange={(e) => setCaster(i, "social", e.target.value)} maxLength={24} />
            </label>
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
        The layout sets how many caster slots show on stream. Empty slots show a placeholder.
      </p>
    </section>
  );
}
